// pipeline.js: from a collection to a deck, with no EDHREC and no hand lists. Runs in the browser and in node.
//   prepare(cards, labels, commanderName, opts) -> { commander, pool, support, landPool, notes }
//   buildDeck(prep, opts) -> { spells, lands, names, log, score }
// cards: normalised card objects (see normCard). labels: Map name -> record line ("name|mv|types|spec") from the labeller.
// Steps: legal cards in the commander's colours -> records (label if there is one, else a plain body or spell) -> support picks by text
// (removal, ramp, counterspells) -> pool -> search (build.js) with the mana base chosen per candidate deck (lands.js).
(function (root) {
  const Sim = root.LoopSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const Build = root.LoopBuild || (typeof require !== "undefined" ? require("./build.js") : null);
  const Themes = root.LoopThemes || (typeof require !== "undefined" ? require("./themes.js") : null);
  const Lands = root.LoopLands || (typeof require !== "undefined" ? require("./lands.js") : null);

  // keep only what the builder reads from a Scryfall card object (also keeps the browser cache small)
  function normCard(c, rarityOverride) {
    const f = c.card_faces || [];
    const f0 = f[0] || {};
    return {
      name: c.name, cmc: c.cmc || 0, mana_cost: c.mana_cost || f0.mana_cost || "", type_line: c.type_line || f0.type_line || "",
      oracle_text: c.oracle_text || f.map((x) => x.oracle_text || "").join(" // "), power: c.power ?? f0.power ?? null,
      color_identity: c.color_identity || [], produced_mana: c.produced_mana || [], legal: !c.legalities || c.legalities.commander === "legal",
      rarity: rarityOverride || c.rarity || "", edhrec_rank: c.edhrec_rank == null ? null : c.edhrec_rank,
    };
  }

  const isLandCard = (c) => /\bLand\b/.test(c.type_line.split("//")[0]) && !/Creature/.test(c.type_line.split("//")[0]);
  const extra = (c) => ({ mana_cost: c.mana_cost, produced_mana: c.produced_mana, oracle: c.oracle_text });
  const subset = (a, b) => a.every((x) => b.includes(x));
  const ENGINE_ITEM = /(on:|upk:|cmb:|etb:|res:|act:|hit:|tap:|dbl:|anth|pa:)/;

  // a label is a model's reading of a card; it must be backed by the card's own text, or the card is treated as plain (The Endstone was labelled "draw on every cast": its text has no draw)
  function labelProblem(c, spec) {
    const t = c.oracle_text || ""; spec = spec || "";
    const need = (re, rx, what) => (re.test(spec) && !rx.test(t) ? what : null);
    return need(/\bdraw:|drawnet:/, /\b(draw|investigate|Clue|connive|loot|discard|cycling)/i, "draw") || need(/\btok:|food:/, /\b(create|token|populate|amass|investigate|Food|Clue|Treasure|incubate|manifest|offspring)/i, "tokens")
      || need(/tap:mana|mana:/, /\bAdd\b|add (?:one|two|three|X)/i, "mana") || need(/\bdmg:/, /damage|loses? (?:\d|X|that)|each opponent loses|drain|life/i, "damage") || need(/on:cast/, /\bcast/i, "cast trigger")
      || need(/on:enter|etb:/, /\benters?\b/i, "enter trigger") || need(/upk:/, /upkeep/i, "upkeep") || need(/cmb:/, /attack|combat/i, "combat trigger") || need(/hit:/, /combat damage/i, "hit trigger") || need(/red:/, /cost[^.]*less|less to cast/i, "cost reducer")
      || (/tap:mana/.test(spec) && /Spend this mana only/i.test(t) ? "restricted mana" : null);
  }
  function recordFor(c, labels) {
    const line = labels && labels.get(c.name);
    const plain = Sim.plainRecord(c.name, c.cmc, c.type_line, c.power, extra(c));
    if (!line) return plain;
    const r = Sim.parseRecords(line).get(c.name);
    if (!r) return plain;
    if (labelProblem(c, line.split("|")[3])) return plain;
    r.mv = c.cmc; r.pips = plain.pips; r.types = plain.types;          // the card's own numbers and types beat the label's
    if (r.types.has("creature") && !r.power) r.power = Number(c.power) || 0;
    return r;
  }

  // cards that cannot help this deck whatever the simulator says: they need something it does not have, or work against it
  function deadFor(c, x) {
    const t = text(c), first = c.type_line.split("//")[0];
    if (/Spend this mana only/i.test(t) && /\bAdd\b/.test(t)) return true;                       // restricted mana is not ramp for a general deck
    if (/your life total becomes/i.test(t)) return true;
    if (/search your library for a card named/i.test(t)) return true;                          // a tutor for specific cards the deck does not hold
    if (/target opponent draws|each player draws|you and target opponent each draw|each player discards? (?:their|a) hand|each player shuffles/i.test(t)) return true;
    if (/blocked or was blocked by an? [A-Z]/.test(t)) return true;                            // needs a creature type it does not have
    for (const m of t.matchAll(/\b(White|Blue|Black|Red|Green) (?:creature )?spells you cast cost/g)) if (!x.ident.includes({ White: "W", Blue: "U", Black: "B", Red: "R", Green: "G" }[m[1]])) return true;   // a cost cut for a colour the deck is not
    if (x.gyCmd && /exile all graveyards|exile (?:any number of )?target players?'? graveyards?|exile target player's graveyard|exile (?:up to one )?target cards? from a graveyard|cards in graveyards can't be the targets|shuffle your graveyard into your library|exile all cards from (?:all )?graveyards/i.test(t)) return true;   // graveyard hate in a graveyard deck
    if (/Creature/.test(first) && /^Defender\s*$/i.test(t.trim())) return true;
    if (/can't attack or block unless/i.test(t)) return true;                                   // a body that mostly cannot act
    if (/another (?:creature|permanent|card) named|if you control (?:another|a) [^.]*named|discard another card named/i.test(t)) return true;   // needs a second copy of itself
    if (/at the beginning of your upkeep, tap (?:this|it)\b/i.test(t)) return true;
    if (/destroy target (?:red|blue|white|black|green) (?:permanent|creature)|target (?:red|blue|white|black|green) (?:permanent|creature|spell)/i.test(t) && /^(?:Instant|Sorcery)/.test(first)) return true;   // colour hate for a colour the game may not have
    if (/pay \d+ life: Add|\{T\}, Pay \d+ life: Add/i.test(t)) return true;               // life-paying mana               // a wall with no text
    // a lord or payoff for a creature type the deck is not built on ("Goblins you control ..." in a deck with no Goblins)
    if (!/Changeling/.test(t)) for (const w of new Set(t.match(/\b[A-Z][a-z]+(?:-[A-Za-z]+)?\b/g) || [])) {
      const T = types0has(x.types, w); if (!T || x.typal.includes(T) || new RegExp("\\b" + T + "\\b").test(first.split("\u2014")[1] || "")) continue;
      if (new RegExp("\\b" + plural(T) + "\\b[^.:;]{0,40}?(?: you control| spells?)").test(t) && T.length > 3) return true;
    }
    return false;
  }
  const types0has = (types, w) => (types.has(w) ? w : types.has(w.replace(/es$/, "")) ? w.replace(/es$/, "") : types.has(w.replace(/s$/, "")) ? w.replace(/s$/, "") : null);
  // support roles from the card text. Each returns a quality number (lower is better) or null.
  const text = (c) => c.oracle_text.replace(/\([^)]*\)/g, "");
  const ROLE = {
    removal: (c) => {
      const t = text(c);
      if (/Creature/.test(c.type_line)) return null;
      if (!/(destroy|exile) target (?:\w+ )?(creature|permanent|nonland permanent|artifact|enchantment|planeswalker)/i.test(t) && !/deals? \d+ damage to (?:target creature|any target)/i.test(t) && !/target creature gets -\d+\/-\d+/i.test(t)) return null;
      if (/you control/.test(t.split(/destroy|exile/i)[1] || "") && !/opponent/.test(t)) return null;
      return c.cmc + (/Instant/.test(c.type_line) ? 0 : 0.6);
    },
    ramp: (c) => {
      const t = text(c);
      if (c.cmc > 3 || /\{X\}/.test(c.mana_cost)) return null;
      const tapAdd = (/(?:^|\n)\{T\}: Add /.test(t) || /(?:^|\n)\{\d\}, \{T\}: Add \{\w\}\{\w\}/.test(t)) && !/charge counter|Activate only/.test(t);   // a repeatable source that nets mana: {T}, or a Signet ({1},{T}: two mana); never a one-shot sacrifice
      if (/Artifact/.test(c.type_line) && !/Creature/.test(c.type_line) && tapAdd) return c.cmc + (/any color|\{[WUBRG]\}/.test(t) ? 0 : 0.5);
      if (/Creature/.test(c.type_line) && tapAdd && c.cmc <= 2) return c.cmc + 0.8;
      if (/(Sorcery|Instant)/.test(c.type_line) && /search your library for (?:a|up to \w+) (?:basic )?land/i.test(t)) return c.cmc + 0.4;
      return null;
    },
    counter: (c) => (/Counter target (?:spell|noncreature spell)/i.test(text(c)) && /Instant/.test(c.type_line) && c.cmc <= 3 ? c.cmc : null),
  };
  const rankOf = (c) => (c.edhrec_rank == null ? 1e9 : c.edhrec_rank);

  // creature types the commander cares about: a type named as "Spiders you control", "other Spiders", "a Spider spell" (not one it merely makes: "create a 1/1 Thopter token")
  const typesMemo = new WeakMap();
  function creatureTypes(cards) {
    if (typesMemo.has(cards)) return typesMemo.get(cards);
    const set = new Set(); typesMemo.set(cards, set);
    for (const c of cards) { const first = c.type_line.split("//")[0]; if (!/Creature|Kindred|Tribal/.test(first) || !first.includes("\u2014")) continue; for (const w of first.split("\u2014")[1].trim().split(/\s+/)) if (w.length > 2) set.add(w); }
    return set;
  }
  const plural = (T) => (/f$/.test(T) ? T.slice(0, -1) + "(?:f|ves)" : T === "Mouse" ? "(?:Mouse|Mice)" : T + "(?:s|es)?");
  function typalOf(commanderCard, types) {
    const t = text(commanderCard), out = [];
    for (const T of types) {
      const re = new RegExp("(?:\\b(?:other|another|each|all|every|each other|target|a|an|nontoken|non-token|attacking|untapped|tapped)\\s+)?\\b" + plural(T) + "\\b[^.,;:]{0,14}?(?:you control|your team controls|you controlled|an opponent controls|spells?|cards?|enters|attacks|dies|in your graveyard)");
      const noTok = t.replace(/create[^.]*?token/gi, " ");   // a type it only makes is not a type it cares about
      if (re.test(noTok)) out.push(T);
    }
    // a list of types: "Insect, Leech, Slug, or Worm you control attacks" names every one of them
    const listRe = /\b((?:[A-Z][a-z-]+(?:, or |,? or |,? and\/or |, and |,? and |, ))+[A-Z][a-z-]+)\b[^.,;:]{0,14}?(?:you control|your team controls|you controlled|an opponent controls|spells?|cards?|enters|attacks|dies|in your graveyard)/g;
    const noTok2 = t.replace(/create[^.]*?token/gi, " "); let m;
    while ((m = listRe.exec(noTok2))) for (const w of m[1].split(/, or |,? or |,? and\/or |, and |,? and |, /)) { for (const T of [w, w.replace(/es$/, ""), w.replace(/s$/, "")]) if (types.has(T) && !out.includes(T)) { out.push(T); break; } }
    return out;
  }
  // how much a commander cares about a type: strong when it is that type itself, or its text has a lord or a trigger on it (other/another/each T, whenever a T ...); weak when it only grants something ("Thopters you control have haste")
  function typalStrong(cm, T) {
    if (isReal(cm, T)) return true;
    const t = text(cm).replace(/create[^.]*?token/gi, " "), P = plural(T);
    if (new RegExp("(?:, | or | and |, or )" + P + "\\b|\\b" + P + "(?:, | or )[A-Z]").test(t)) return true;   // named in a list ("Insect, Leech, Slug, or Worm you control attacks"): the list is the plan
    return new RegExp("\\b(?:other|another|each other|each|all|every|whenever (?:a|an|one or more|another)(?: nontoken)?)\\s+" + P + "\\b").test(t) || new RegExp("\\b" + P + "\\b[^.]{0,30}?get [+-]\\d").test(t);
  }
  const isChangeling = (c) => /Creature/.test(c.type_line.split("//")[0]) && /\bChangeling\b/.test(c.oracle_text);
  const isReal = (c, T) => { const first = c.type_line.split("//")[0]; return /Creature|Kindred|Tribal/.test(first) && (first.split("\u2014")[1] || "").split(/\s+/).includes(T); };
  const isTypal = (c, T) => { const first = c.type_line.split("//")[0]; return (/Creature|Kindred|Tribal/.test(first) && (first.split("\u2014")[1] || "").split(/\s+/).includes(T)) || (/Creature/.test(first) && /\bChangeling\b/.test(c.oracle_text)); };
  const mentionsTypal = (c, T) => new RegExp("\\b" + plural(T) + "\\b[^.]{0,20}?(?:you control|spell|card)", "").test(text(c)) && !isTypal(c, T);

  // who can be paired with this card as a second commander (Partner, Partner with, Friends forever, Choose a Background, Doctor's companion)
  const stripR = (c) => c.oracle_text.replace(/\([^)]*\)/g, "");
  function partnersOf(card, cards) {
    const t = stripR(card), out = new Map(), add = (c) => { if (c.name !== card.name && c.legal) out.set(c.name, c); };
    const withM = t.match(/^Partner with ([^\n(]+)/m);
    if (withM) { const want = withM[1].trim(); for (const c of cards) if (c.name === want || c.name.split(" // ")[0] === want) add(c); return [...out.values()]; }
    const pm = t.match(/^Partner(?: ?[\u2014-] ?[^\n(]*)?$/m);
    if (pm && !/^Partner with/m.test(t)) for (const c of cards) { const m2 = stripR(c).match(/^Partner(?: ?[\u2014-] ?[^\n(]*)?$/m); if (m2 && m2[0].trim() === pm[0].trim() && !/^Partner with/m.test(stripR(c))) add(c); }
    if (/^Friends forever/m.test(t)) for (const c of cards) if (/^Friends forever/m.test(stripR(c))) add(c);
    if (/^Choose a Background/m.test(t)) for (const c of cards) if (/Background/.test(c.type_line.split("//")[0]) && /Legendary/.test(c.type_line)) add(c);
    if (/Background/.test(card.type_line.split("//")[0])) for (const c of cards) if (/^Choose a Background/m.test(stripR(c))) add(c);
    if (/^Doctor's companion/m.test(t)) for (const c of cards) if (/Time Lord Doctor/.test(c.type_line)) add(c);
    if (/Time Lord Doctor/.test(card.type_line)) for (const c of cards) if (/^Doctor's companion/m.test(stripR(c))) add(c);
    return [...out.values()];
  }

  function prepare(cards, labels, commanderName, opts) {
    opts = opts || {};
    const by = new Map(); for (const c of cards) if (!by.has(c.name)) by.set(c.name, c);
    const cmdrCard = by.get(commanderName);
    if (!cmdrCard) throw new Error("commander not in the collection: " + commanderName);
    const cmdr2Card = opts.partner ? by.get(opts.partner) : null;
    if (opts.partner && !cmdr2Card) throw new Error("partner not in the collection: " + opts.partner);
    const ident = cmdr2Card ? [...new Set(cmdrCard.color_identity.concat(cmdr2Card.color_identity))] : cmdrCard.color_identity;
    const bothNames = [commanderName].concat(cmdr2Card ? [cmdr2Card.name] : []);
    const pauper = opts.format === "pauper";
    const ok = (c) => !bothNames.includes(c.name) && c.legal && subset(c.color_identity, ident) && (!pauper || c.rarity === "common");
    const spellCards = [], landCards = [];
    const types0 = creatureTypes(cards), cmdText = text(cmdrCard) + " " + (cmdr2Card ? text(cmdr2Card) : "");
    const typal0 = [...new Set(typalOf(cmdrCard, types0).concat(cmdr2Card ? typalOf(cmdr2Card, types0) : []))];
    const gyCmd = /graveyard/i.test(cmdText), fun0 = new Set((opts.fun || []).map((n) => n.trim()));
    for (const c of by.values()) { if (!ok(c)) continue; if (isLandCard(c)) landCards.push(c); else if (fun0.has(c.name) || !deadFor(c, { ident, typal: typal0, types: types0, gyCmd, cmdText })) spellCards.push(c); }
    const rec = new Map(spellCards.map((c) => [c.name, recordFor(c, labels)]));
    const typalTypes = [...new Set(typalOf(cmdrCard, creatureTypes(cards)).concat(cmdr2Card ? typalOf(cmdr2Card, creatureTypes(cards)) : []))].filter((T) => !(opts.typalOff || []).includes(T)), typalCards = [];
    if (typalTypes.length) for (const c of spellCards) { if (typalTypes.some((T) => isTypal(c, T) || mentionsTypal(c, T))) { const real = typalTypes.some((T) => isReal(c, T) || mentionsTypal(c, T)); rec.get(c.name).typal = real ? 1 : 0.4; if (real) rec.get(c.name).typalReal = true; typalCards.push(c); } }
    // themes the commander's text names: each card that makes or uses one scores a point in the search (capped), like creature types
    const themes = Themes.themesOf(cmdrCard).concat(cmdr2Card ? Themes.themesOf(cmdr2Card) : []).filter((t, i, a) => a.findIndex((u) => u.name === t.name) === i).filter((t) => !(opts.themesOff || []).includes(t.name));
    if (themes.length) for (const c of spellCards) { const r = rec.get(c.name); r.themeIdx = themes.map((t, i) => (t.uses(c) ? i : -1)).filter((i) => i >= 0); r.theme = r.themeIdx.length; }
    // quotas: what the commander's text calls for, scaled to what the collection holds (the audit uses the same numbers)
    const quotas = [];
    themes.forEach((t, i) => { if (t.name === "tokens" && typalTypes.length) return; const supply = spellCards.filter(t.uses).length, need = Math.min(t.hits >= 2 ? 16 : 8, Math.floor(supply * 0.8)); if (need > 0) quotas.push({ name: t.name, need, test: (r) => !!(r.themeIdx && r.themeIdx.includes(i)) }); });
    for (const T of typalTypes) { if (!(typalStrong(cmdrCard, T) || (cmdr2Card && typalStrong(cmdr2Card, T)))) continue; const supply = spellCards.filter((c) => isReal(c, T) || mentionsTypal(c, T)).length, need = Math.min(12, Math.floor(supply * 0.8)); if (need > 0) { const ok2 = new Set(spellCards.filter((c) => isReal(c, T) || mentionsTypal(c, T)).map((c) => c.name)); quotas.push({ name: T, need, test: (r) => ok2.has(r.name) }); } }
    // a small prior from how widely a card is played anywhere (Scryfall's edhrec_rank, when the card has one): breaks ties between cards the simulator rates alike
    for (const c of spellCards) rec.get(c.name).prior = c.edhrec_rank ? Math.max(0, Math.min(1, 1 - Math.log10(c.edhrec_rank) / 4.5)) : 0.25;
    const cmdr = recordFor(cmdrCard, labels); cmdr.pips = Sim.pipsOf(cmdrCard.mana_cost);
    let cmdr2 = null; if (cmdr2Card) { cmdr2 = recordFor(cmdr2Card, labels); cmdr2.pips = Sim.pipsOf(cmdr2Card.mana_cost); }
    // support: the best few of each role, by cost then popularity when the data has it
    const support = [], used = new Set(), funKept = [], funRejected = [];
    for (const n of (opts.fun || []).slice(0, 5)) { const c = by.get(n.trim()) || [...by.values()].find((x) => x.name.split(" // ")[0].toLowerCase() === n.trim().toLowerCase()); if (c && rec.has(c.name) && !used.has(c.name)) { used.add(c.name); support.push(rec.get(c.name)); funKept.push(c.name); } else if (n.trim()) funRejected.push(n.trim()); }
    const take = (role, n) => {
      const scored = spellCards.map((c) => [c, ROLE[role](c)]).filter((x) => x[1] != null && !used.has(x[0].name)).sort((a, b) => a[1] - b[1] || rankOf(a[0]) - rankOf(b[0]) || (a[0].name < b[0].name ? -1 : 1));
      for (const [c] of scored.slice(0, n)) { used.add(c.name); support.push(rec.get(c.name)); }
      return Math.min(n, scored.length);
    };
    const want = Object.assign({ removal: 6, ramp: Number((typeof process !== "undefined" && process.env && process.env.RAMP_WANT) || 10) + (cmdrCard.cmc >= 6 ? 2 : 0), counter: ident.includes("U") ? 2 : 0 }, opts.support || {});
    const got = {}; for (const role of ["removal", "ramp", "counter"]) got[role] = take(role, want[role]);
    // pool: every card whose record does something, then the best plain bodies
    const engine = [], plainCre = [];
    for (const c of spellCards) {
      if (used.has(c.name)) continue;
      const r = rec.get(c.name), line = labels && labels.get(c.name);
      if (r.listed && line && ENGINE_ITEM.test(line.split("|")[3] || "")) engine.push(r);
      else if (r.types.has("creature") && r.mv <= 6 && r.power >= 2 && !/\bDefender\b/.test(text(by.get(r.name) || { oracle_text: "" }))) plainCre.push(r);
    }
    const cmdLine = labels && labels.get(commanderName), cmdSim = !!(cmdLine && ENGINE_ITEM.test((cmdLine.split("|")[3] || ""))) || (cmdr2Card && !!((labels && labels.get(cmdr2Card.name)) && ENGINE_ITEM.test((labels.get(cmdr2Card.name).split("|")[3] || ""))));
    // a loop that never touches the commander's text is a different deck: keep engine cards only when they share a theme or type with the commander, or are plain value (draw or mana), unless the commander's own trigger is simulated (then the sim judges the link)
    const linked = (r) => cmdSim || (r.themeIdx && r.themeIdx.length) || r.typal || !/(tok:|food:|dmg:|dbl:|anth)/.test(((labels.get(r.name) || "").split("|")[3]) || "");
    for (let i = engine.length - 1; i >= 0; i--) if (!linked(engine[i])) engine.splice(i, 1);
    const weight = (r) => r.on.length * 3 + r.upk.length * 2 + r.cmb.length * 2 + r.res.length + r.etb.length + (r.act ? r.act.length : 0) + (r.tapMana ? 2 : 0) + (r.hasteAll ? 1 : 0) + r.hit.length * 2 + (r.dblArt || r.dblEnter || r.dblCastIs || r.dblCastCre ? 5 : 0) + (r.pa || r.anth || r.anthT ? 3 : 0);
    engine.sort((a, b) => weight(b) - weight(a) || a.mv - b.mv); plainCre.sort((a, b) => b.power / Math.max(1, b.mv) - a.power / Math.max(1, a.mv));
    const typalRecs = typalCards.map((c) => rec.get(c.name)).filter((r) => !used.has(r.name)).sort((a, b) => (b.typal && a.typal ? b.power / Math.max(1, b.mv) - a.power / Math.max(1, a.mv) : 0));
    const themed = themes.length ? spellCards.map((c) => rec.get(c.name)).filter((r) => r.theme && !used.has(r.name)).sort((a, b) => b.theme - a.theme || b.power - a.power).slice(0, 150) : [];
    const quotaRecs = []; for (const q of quotas) quotaRecs.push(...spellCards.map((c) => rec.get(c.name)).filter((r) => !used.has(r.name) && q.test(r)).sort((a, b) => (b.prior || 0) - (a.prior || 0) || a.mv - b.mv).slice(0, 40));
    let pool = support.concat(typalRecs.slice(0, opts.maxTypal || 120), engine.slice(0, opts.maxEngine || 800), themed, quotaRecs, plainCre.slice(0, opts.maxPlain || 90));
    { const seen = new Set(); pool = pool.filter((r) => (seen.has(r.name) ? false : (seen.add(r.name), true))); }
    const landPool = [];
    for (const c of landCards) { const r = Sim.plainRecord(c.name, 0, c.type_line, 0, extra(c)); if (r.produces.length && !/Basic/.test(c.type_line)) landPool.push(r); }
    return { quotas, commander: cmdr, commander2: cmdr2, commanderCard: cmdrCard, commander2Card: cmdr2Card, pool, support, landPool, notes: { typalStrong: typalTypes.filter((T) => typalStrong(cmdrCard, T) || (cmdr2Card && typalStrong(cmdr2Card, T))), fun: funKept, funRejected, themes: themes.map((t) => t.name).join(", ") || undefined, typal: typalTypes.join("/") ? typalTypes.join("/") + " (" + typalCards.length + " owned)" : undefined, identity: ident.join(""), legalSpells: spellCards.length, engine: engine.length, plainBodies: plainCre.length, support: got, lands: landPool.length } };
  }

  // what a commander's text talks about and how many cards of each the collection holds (no build needed)
  function analyze(cards, labels, commanderName, opts) {
    opts = opts || {};
    const by = new Map(); for (const c of cards) if (!by.has(c.name)) by.set(c.name, c);
    const cm = by.get(commanderName); if (!cm) return null;
    const cm2 = opts.partner ? by.get(opts.partner) : null;
    const pauper = opts.format === "pauper", ident = cm2 ? [...new Set(cm.color_identity.concat(cm2.color_identity))] : cm.color_identity;
    const pool = [...by.values()].filter((c) => c.name !== commanderName && (!cm2 || c.name !== cm2.name) && c.legal && subset(c.color_identity, ident) && !isLandCard(c) && (!pauper || c.rarity === "common"));
    const types = [...new Set(typalOf(cm, creatureTypes(cards)).concat(cm2 ? typalOf(cm2, creatureTypes(cards)) : []))].map((T) => ({ name: T, owned: pool.filter((c) => isReal(c, T) || mentionsTypal(c, T)).length, changelings: pool.filter(isChangeling).length }));
    const themes = Themes.themesOf(cm).concat(cm2 ? Themes.themesOf(cm2) : []).filter((t, i, a) => a.findIndex((u) => u.name === t.name) === i).map((t) => ({ name: t.name, owned: pool.filter(t.uses).length }));
    const line = labels && labels.get(commanderName);
    return { identity: ident, typal: types, themes, simulated: !!(line && ENGINE_ITEM.test((line.split("|")[3] || ""))), partners: partnersOf(cm, cards).map((c) => c.name), poolSize: pool.length };
  }
  const ROLE_RE = { removal: /(destroy|exile) target|deals? \d+ damage to (?:target creature|any target)|-\d+\/-\d+|counter target/i, ramp: /\{T\}[^.]*: Add|search your library for[^.]*land/i, draw: /\bdraws?\b/i };
  const firstType = (c) => (c.type_line.split("//")[0].match(/Creature|Planeswalker|Instant|Sorcery|Artifact|Enchantment|Battle|Land/) || ["Other"])[0];
  // does the finished deck support what the commander says? returns warnings in plain words
  function audit(cmdrCard, spells, allCards, opts) {
    opts = opts || {};
    const cm2 = opts.commander2Card || null, flags = [], ident = cm2 ? [...new Set(cmdrCard.color_identity.concat(cm2.color_identity))] : cmdrCard.color_identity, types = creatureTypes(allCards);
    const pool = allCards.filter((c) => c.legal && c.name !== cmdrCard.name && (!cm2 || c.name !== cm2.name) && !isLandCard(c) && subset(c.color_identity, ident) && (opts.format !== "pauper" || c.rarity === "common"));
    const T = (c) => text(c);
    const roles = { removal: spells.filter((c) => !/Creature/.test(c.type_line) && ROLE_RE.removal.test(T(c))).length, ramp: spells.filter((c) => c.cmc <= 4 && ROLE_RE.ramp.test(T(c))).length, draw: spells.filter((c) => ROLE_RE.draw.test(T(c))).length, creatures: spells.filter((c) => /Creature/.test(c.type_line)).length };
    const typal = [...new Set(typalOf(cmdrCard, types).concat(cm2 ? typalOf(cm2, types) : []))].filter((t) => !(opts.typalOff || []).includes(t));
    for (const t of typal) { if (!(typalStrong(cmdrCard, t) || (cm2 && typalStrong(cm2, t)))) continue; const supply = pool.filter((c) => isReal(c, t) || mentionsTypal(c, t)).length, n = spells.filter((c) => isReal(c, t) || mentionsTypal(c, t)).length; if (supply >= 12 && n < Math.min(12, Math.floor(supply * 0.8))) flags.push("Only " + n + " " + t + " cards in the deck; you own " + supply + " that fit."); }
    for (const th of Themes.themesOf(cmdrCard).concat(cm2 ? Themes.themesOf(cm2) : []).filter((t, i, a) => a.findIndex((u) => u.name === t.name) === i)) { if ((opts.themesOff || []).includes(th.name) || (th.name === "tokens" && typal.length)) continue; const supply = pool.filter(th.uses).length, n = spells.filter(th.uses).length; if (supply >= 15 && n < Math.min(th.hits >= 2 ? 16 : 8, Math.floor(supply * 0.8))) flags.push("Only " + n + " '" + th.name + "' cards, though the commander talks about it and you own " + supply + "."); }
    if (!typal.length && !Themes.themesOf(cmdrCard).concat(cm2 ? Themes.themesOf(cm2) : []).length) flags.unshift("The builder could not read a plan from this commander's text (no creature type or theme it knows), so the deck is built around the commander's body and generally strong cards. Treat it as a starting list.");
    // thin support: what the commander talks about, but the collection owns too little of it for the plan to run
    const thin = [];
    for (const t of typal) { if (!(typalStrong(cmdrCard, t) || (cm2 && typalStrong(cm2, t)))) continue; const supply = pool.filter((c) => isReal(c, t) || mentionsTypal(c, t)).length; if (supply < 12) thin.push(t + " (you own " + supply + ")"); }
    for (const th of Themes.themesOf(cmdrCard).concat(cm2 ? Themes.themesOf(cm2) : []).filter((x, i, arr) => arr.findIndex((u) => u.name === x.name) === i)) { if ((opts.themesOff || []).includes(th.name) || (th.name === "tokens" && typal.length)) continue; const supply = pool.filter(th.uses).length; if (supply < 15) thin.push(th.name + " (you own " + supply + ")"); }
    if (thin.length) flags.unshift("Your collection is thin for this commander's plan: " + thin.join(", ") + ". The deck will lean on general good cards for the rest.");
    if (roles.removal < 4) flags.push("Only " + roles.removal + " removal or counter spells."); if (roles.ramp < 4) flags.push("Only " + roles.ramp + " mana rocks, dorks or land search."); if (roles.creatures < 10) flags.push("Only " + roles.creatures + " creatures.");
    return { flags, roles };
  }
  // everything the report shows: stats, curve, types, per-card job and tags, warnings
  function describe(prep, built, cards, opts) {
    opts = opts || {};
    const by = new Map(); for (const c of cards) if (!by.has(c.name)) by.set(c.name, c);
    const spells = built.names.map((n) => by.get(n)).filter(Boolean);
    const curve = Array(8).fill(0), typeCount = {};
    for (const c of spells) { if (/Land/.test(c.type_line || "")) continue; curve[Math.min(7, Math.floor(c.cmc))]++; const t = firstType(c); typeCount[t] = (typeCount[t] || 0) + 1; }
    typeCount.Land = built.lands.length + spells.filter((c) => /Land/.test(c.type_line || "")).length; delete typeCount.Land_; 
    const typalTypes = [...new Set(typalOf(prep.commanderCard, creatureTypes(cards)).concat(prep.commander2Card ? typalOf(prep.commander2Card, creatureTypes(cards)) : []))].filter((t) => !(opts.typalOff || []).includes(t));
    const themes = Themes.themesOf(prep.commanderCard).concat(prep.commander2Card ? Themes.themesOf(prep.commander2Card) : []).filter((t, i, a) => a.findIndex((u) => u.name === t.name) === i).filter((t) => !(opts.themesOff || []).includes(t.name));
    const rows = built.spells.map((r) => { const c = by.get(r.name) || {}; const tags = []; for (const t of typalTypes) if (isTypal(c, t) || mentionsTypal(c, t)) tags.push(t); for (const th of themes) if (th.uses(c)) tags.push(th.name); let job = jobOf(r); if (/^Plain|^Other/.test(job)) { const tx = c.oracle_text ? text(c) : ""; job = /Creature/.test(c.type_line || "") ? "Creatures (bodies)" : ROLE_RE.removal.test(tx) ? "Removal & interaction" : ROLE_RE.ramp.test(tx) ? "Mana" : ROLE_RE.draw.test(tx) ? "Card flow" : /Aura|Equipment/.test(c.type_line || "") ? "Auras & equipment" : "Other"; }
      return { name: r.name, cmc: c.cmc || 0, type: firstType(c), job, tags, support: prep.support.some((s) => s.name === r.name), fun: (prep.notes.fun || []).includes(r.name) }; });
    const a = audit(prep.commanderCard, spells, cards, Object.assign({}, opts, { commander2Card: prep.commander2Card }));
    const nl = spells.filter((c) => !/Land/.test(c.type_line || "")); const avg = nl.length ? nl.reduce((s, c) => s + c.cmc, 0) / nl.length : 0;
    return { rows, curve, typeCount, roles: a.roles, warnings: a.flags, avgMv: Math.round(avg * 100) / 100, typal: typalTypes, themes: themes.map((t) => t.name) };
  }

  // after the search: any quota the deck misses is filled with the best cards for it, replacing the weakest unrelated cards (judged by the simulator)
  function repair(prep, deck, o) {
    const quotas = prep.quotas || [], mk = (s) => s.concat(o.landsFn(s)), pri = (r) => r.prior || 0;
    const inAny = (r) => quotas.some((q) => q.test(r)), isSupport = (r) => prep.support.includes(r);
    const cre = (s) => s.filter((r) => r.types.has("creature")).length;
    let cur = deck.slice(); const repairs = [];
    for (const q of quotas) {
      let guard = 0;
      while (cur.filter(q.test).length < q.need && guard++ < 14) {
        const cands = prep.pool.filter((r) => !cur.includes(r) && q.test(r)).sort((a, b) => pri(b) - pri(a) || a.mv - b.mv).slice(0, 12);
        if (!cands.length) { if (typeof process !== "undefined" && process.env && process.env.REPAIR_DEBUG) console.error("repair: no candidates for", q.name); break; }
        const base = Build.score(mk(cur), o.games, o.scoreOpts), blank = Sim.plainRecord("blank", 3, "Sorcery", 0);
        const counts = quotas.map((qq) => cur.filter(qq.test).length), removable = (r) => !isSupport(r) && quotas.every((qq, i) => !qq.test(r) || counts[i] > qq.need);
        const victims = cur.filter(removable).map((r) => ({ r, v: base - Build.score(mk(cur.map((c) => (c === r ? blank : c))), o.games, o.scoreOpts) })).sort((a, b) => a.v - b.v).slice(0, 14);
        if (!victims.length) { if (typeof process !== "undefined" && process.env && process.env.REPAIR_DEBUG) console.error("repair: no victims for", q.name, "deck", cur.length, "protected", cur.filter((r) => inAny(r)).length, "support", cur.filter(isSupport).length); break; }
        let best = null;
        for (const c of cands) for (const { r } of victims) { const t = cur.map((x) => (x === r ? c : x)); if (cre(t) < Math.min(o.minCreatures, cre(cur))) continue; const s = Build.score(mk(t), o.games, o.scoreOpts); if (!best || s > best.s) best = { s, r, c }; }
        if (!best) { if (typeof process !== "undefined" && process.env && process.env.REPAIR_DEBUG) console.error("repair: no legal swap for", q.name); break; }
        cur = cur.map((x) => (x === best.r ? best.c : x)); repairs.push(q.name + ": +" + best.c.name + " -" + best.r.name);
      }
    }
    cur.repairs = repairs; return cur;
  }

  const BASIC_NAME = { W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest", C: "Wastes" };
  const themesLen = (prep) => (prep.notes.themes ? 1 : 0);
  function buildDeck(prep, opts) {
    opts = opts || {};
    const size = (opts.size || 62) - (prep.commander2 ? 1 : 0), total = prep.commander2 ? 98 : 99;
    const basicRec = (col) => Sim.plainRecord("Basic " + col, 0, "Basic Land", 0, { produced_mana: [col] });
    const landsFn = (spells) => Lands.chooseLands(spells, [prep.commander].concat(prep.commander2 || []), prep.landPool, total - spells.length, basicRec);
    const land = Sim.plainRecord("Land", 0, "Basic Land", 0);
    const res = Build.build(prep.pool, {
      weights: { dmg: 1, ctrig: 6, typal: prep.notes.typalStrong && prep.notes.typalStrong.length ? 1.5 : prep.notes.typal ? 0.4 : 0, theme: themesLen(prep) ? 2.6 : 0, prior: opts.prior == null ? 0.8 : opts.prior }, dmgCap: 45, castCap: 14, drawCap: 20, ctrigCap: 6, typalCap: 26, themeCap: 24, minCreatures: opts.minCreatures == null ? 16 : opts.minCreatures, landsFn, games: opts.games || 80, rounds: opts.rounds || 3,
      size, land, support: prep.support, commander: prep.commander, commander2: prep.commander2, seed: opts.seed || 5, onProgress: opts.onProgress,
    });
    const deck = repair(prep, res.deck, { landsFn, land, games: Math.max(30, Math.round((opts.games || 80) / 2)), seed: opts.seed || 5, minCreatures: opts.minCreatures == null ? 16 : opts.minCreatures, scoreOpts: { weights: { dmg: 1, ctrig: 6, typal: 0, theme: 0, prior: 0 }, dmgCap: 45, castCap: 14, drawCap: 20, ctrigCap: 6, landsFn, commander: prep.commander, commander2: prep.commander2, seed: opts.seed || 5 } });
    res.deck = deck; res.repairs = deck.repairs || [];
    const lands = landsFn(res.deck);
    const counts = new Map();
    for (const l of lands) { const n = /^Basic /.test(l.name) ? BASIC_NAME[l.name.slice(6)] : l.name; counts.set(n, (counts.get(n) || 0) + 1); }
    return { spells: res.deck, lands, names: res.deck.map((r) => r.name), landCounts: counts, log: res.log, score: res.score, repairs: res.repairs };
  }

  // export: Moxfield text, Forge .dck
  function toMoxfield(prep, built) {
    const out = ["1 " + prep.commanderCard.name]; if (prep.commander2Card) out.push("1 " + prep.commander2Card.name); for (const n of built.names) out.push("1 " + n);
    for (const [n, c] of built.landCounts) out.push(c + " " + n); return out.join("\n") + "\n";
  }
  function toForge(prep, built, tag) {
    const lines = ["[metadata]", "Name=" + prep.commanderCard.name + (tag ? " " + tag : ""), "[Commander]", "1 " + prep.commanderCard.name]; if (prep.commander2Card) lines.push("1 " + prep.commander2Card.name); lines.push("[Main]");
    for (const n of built.names) lines.push("1 " + n); for (const [n, c] of built.landCounts) lines.push(c + " " + n); return lines.join("\n") + "\n";
  }

  // the loop in words, from the commander's own record
  function planSentence(prep, report, simulated) {
    const bits = [];
    if (report.typal.length) bits.push("the creature types " + report.typal.join(", "));
    if (report.themes.length) bits.push("the themes " + report.themes.join(", "));
    const names = [prep.commanderCard.name].concat(prep.commander2Card ? [prep.commander2Card.name] : []).join(" and ");
    const around = bits.length ? "Built around " + bits.join(" and ") + " that " + names + (prep.commander2Card ? " talk" : " talks") + " about, with ramp, removal and a mana base chosen for the colours." : "Nothing in the commander's text names a creature type or theme the builder knows, so it is built around the commander's body and the cards that do something on their own.";
    return (simulated ? loopSentence(prep.commander) + " " : "The commander's own trigger is not simulated. ") + around;
  }
  function loopSentence(rec) {
    const bits = [];
    const EV = { "cast.nc": "you cast a noncreature spell", "cast.is": "you cast an instant or sorcery", "cast.art": "you cast an artifact spell", "cast.any": "you cast a spell", "enter.art": "an artifact enters", "enter.tok": "a token enters", "sac.food": "you sacrifice a Food" };
    const OUT = (o) => o.kind === "tok" ? "make a " + (o.args[1] === "X" || o.args[1] === "M" ? "X/X" : o.args[1] + "/" + o.args[1]) + " token" : o.kind === "draw" ? "draw " + o.args[0] : o.kind === "mana" ? "add " + o.args[0] + " mana" : o.kind === "dmg" ? "deal " + o.args[0] + " damage" : o.kind === "grow" ? "grow +" + o.args[0] : o.kind === "food" ? "make " + o.args[0] + " Food" : o.kind;
    for (const t of rec.on) bits.push("each time " + (EV[t.ev] || t.ev) + ": " + t.outs.map(OUT).join(", "));
    for (const [k, w] of [["upk", "each upkeep"], ["cmb", "each combat"], ["etb", "when it enters"]]) if (rec[k].length) bits.push(w + ": " + rec[k].map(OUT).join(", "));
    if (rec.typalNote) bits.unshift(rec.typalNote);
    return bits.length ? "Runs on: " + bits.join("; ") + "." : "No trigger was read for this commander, so the deck is built around its body and the cards that do something on their own.";
  }
  // which job a card does in the deck, from its record
  function jobOf(r) {
    if (r.types.has("land")) return "Lands";
    if (r.tapMana || r.res.some((o) => o.kind === "mana")) return "Mana";
    if (r.on.length || r.hit.length || r.hasteAll || r.dblArt || r.dblEnter || r.anth || r.anthT) return "Engine (fires on events)";
    if (r.upk.length || r.cmb.length || (r.act && r.act.length) || r.stay) return "Makers (every turn)";
    if (r.etb.some((o) => o.kind === "team") || r.res.some((o) => o.kind === "team") || r.pa) return "Finishers (scale with the board)";
    if (r.res.some((o) => o.kind === "draw" || o.kind === "free")) return "Card flow";
    if (r.etb.length || r.res.some((o) => o.kind === "tok")) return "Makers (every turn)";
    if (!r.listed) return "Plain cards (bodies, removal, counters)";
    return "Other";
  }
  const api = { labelProblem, deadFor, ROLE, firstType, planSentence, partnersOf, analyze, audit, describe, creatureTypes, typalOf, loopSentence, jobOf, normCard, prepare, buildDeck, toMoxfield, toForge, isLandCard };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopPipeline = api;
})(typeof window !== "undefined" ? window : globalThis);
