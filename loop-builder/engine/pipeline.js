// pipeline.js: from a collection to a deck, with no EDHREC and no hand lists. Runs in the browser and in node.
//   prepare(cards, labels, commanderName, opts) -> { commander, pool, support, landPool, notes }
//   buildDeck(prep, opts) -> { spells, lands, names, log, score }
// cards: normalised card objects (see normCard). labels: Map name -> record line ("name|mv|types|spec") from the labeller.
// Steps: legal cards in the commander's colours -> records (label if there is one, else a plain body or spell) -> support picks by text
// (removal, ramp, counterspells) -> pool -> search (build.js) with the mana base chosen per candidate deck (lands.js).
(function (root) {
  const Sim = root.LoopSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const Build = root.LoopBuild || (typeof require !== "undefined" ? require("./build.js") : null);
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

  function recordFor(c, labels) {
    const line = labels && labels.get(c.name);
    const plain = Sim.plainRecord(c.name, c.cmc, c.type_line, c.power, extra(c));
    if (!line) return plain;
    const r = Sim.parseRecords(line).get(c.name);
    if (!r) return plain;
    r.mv = c.cmc; r.pips = plain.pips; r.types = plain.types;          // the card's own numbers and types beat the label's
    if (r.types.has("creature") && !r.power) r.power = Number(c.power) || 0;
    return r;
  }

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

  function prepare(cards, labels, commanderName, opts) {
    opts = opts || {};
    const by = new Map(); for (const c of cards) if (!by.has(c.name)) by.set(c.name, c);
    const cmdrCard = by.get(commanderName);
    if (!cmdrCard) throw new Error("commander not in the collection: " + commanderName);
    const ident = cmdrCard.color_identity;
    const pauper = opts.format === "pauper";
    const ok = (c) => c.name !== commanderName && c.legal && subset(c.color_identity, ident) && (!pauper || c.rarity === "common");
    const spellCards = [], landCards = [];
    for (const c of by.values()) { if (!ok(c)) continue; if (isLandCard(c)) landCards.push(c); else spellCards.push(c); }
    const rec = new Map(spellCards.map((c) => [c.name, recordFor(c, labels)]));
    // a small prior from how widely a card is played anywhere (Scryfall's edhrec_rank, when the card has one): breaks ties between cards the simulator rates alike
    for (const c of spellCards) rec.get(c.name).prior = c.edhrec_rank ? Math.max(0, Math.min(1, 1 - Math.log10(c.edhrec_rank) / 4.5)) : 0.25;
    const cmdr = recordFor(cmdrCard, labels); cmdr.pips = Sim.pipsOf(cmdrCard.mana_cost);
    // support: the best few of each role, by cost then popularity when the data has it
    const support = [], used = new Set();
    const take = (role, n) => {
      const scored = spellCards.map((c) => [c, ROLE[role](c)]).filter((x) => x[1] != null && !used.has(x[0].name)).sort((a, b) => a[1] - b[1] || rankOf(a[0]) - rankOf(b[0]) || (a[0].name < b[0].name ? -1 : 1));
      for (const [c] of scored.slice(0, n)) { used.add(c.name); support.push(rec.get(c.name)); }
      return Math.min(n, scored.length);
    };
    const want = Object.assign({ removal: 6, ramp: 7, counter: ident.includes("U") ? 2 : 0 }, opts.support || {});
    const got = {}; for (const role of ["removal", "ramp", "counter"]) got[role] = take(role, want[role]);
    // pool: every card whose record does something, then the best plain bodies
    const engine = [], plainCre = [];
    for (const c of spellCards) {
      if (used.has(c.name)) continue;
      const r = rec.get(c.name), line = labels && labels.get(c.name);
      if (r.listed && line && ENGINE_ITEM.test(line.split("|")[3] || "")) engine.push(r);
      else if (r.types.has("creature") && r.mv <= 6 && r.power >= 2) plainCre.push(r);
    }
    const weight = (r) => r.on.length * 3 + r.upk.length * 2 + r.cmb.length * 2 + r.res.length + r.etb.length + (r.act ? r.act.length : 0) + (r.tapMana ? 2 : 0) + (r.hasteAll ? 1 : 0) + r.hit.length * 2 + (r.dblArt || r.dblEnter || r.dblCastIs || r.dblCastCre ? 5 : 0) + (r.pa || r.anth || r.anthT ? 3 : 0);
    engine.sort((a, b) => weight(b) - weight(a) || a.mv - b.mv); plainCre.sort((a, b) => b.power / Math.max(1, b.mv) - a.power / Math.max(1, a.mv));
    const pool = support.concat(engine.slice(0, opts.maxEngine || 800), plainCre.slice(0, opts.maxPlain || 90));
    const landPool = [];
    for (const c of landCards) { const r = Sim.plainRecord(c.name, 0, c.type_line, 0, extra(c)); if (r.produces.length && !/Basic/.test(c.type_line)) landPool.push(r); }
    return { commander: cmdr, commanderCard: cmdrCard, pool, support, landPool, notes: { identity: ident.join(""), legalSpells: spellCards.length, engine: engine.length, plainBodies: plainCre.length, support: got, lands: landPool.length } };
  }

  const BASIC_NAME = { W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest", C: "Wastes" };
  function buildDeck(prep, opts) {
    opts = opts || {};
    const size = opts.size || 62;
    const basicRec = (col) => Sim.plainRecord("Basic " + col, 0, "Basic Land", 0, { produced_mana: [col] });
    const landsFn = (spells) => Lands.chooseLands(spells, prep.commander, prep.landPool, 99 - spells.length, basicRec);
    const land = Sim.plainRecord("Land", 0, "Basic Land", 0);
    const res = Build.build(prep.pool, {
      weights: { dmg: 1, ctrig: 6, prior: opts.prior == null ? 0.8 : opts.prior }, dmgCap: 45, castCap: 14, drawCap: 20, ctrigCap: 6, minCreatures: opts.minCreatures == null ? 16 : opts.minCreatures, landsFn, games: opts.games || 80, rounds: opts.rounds || 3,
      size, land, support: prep.support, commander: prep.commander, seed: opts.seed || 5, onProgress: opts.onProgress,
    });
    const lands = landsFn(res.deck);
    const counts = new Map();
    for (const l of lands) { const n = /^Basic /.test(l.name) ? BASIC_NAME[l.name.slice(6)] : l.name; counts.set(n, (counts.get(n) || 0) + 1); }
    return { spells: res.deck, lands, names: res.deck.map((r) => r.name), landCounts: counts, log: res.log, score: res.score };
  }

  // export: Moxfield text, Forge .dck
  function toMoxfield(prep, built) {
    const out = ["1 " + prep.commanderCard.name + " (Commander)"]; for (const n of built.names) out.push("1 " + n);
    for (const [n, c] of built.landCounts) out.push(c + " " + n); return out.join("\n") + "\n";
  }
  function toForge(prep, built, tag) {
    const lines = ["[metadata]", "Name=" + prep.commanderCard.name + (tag ? " " + tag : ""), "[Commander]", "1 " + prep.commanderCard.name, "[Main]"];
    for (const n of built.names) lines.push("1 " + n); for (const [n, c] of built.landCounts) lines.push(c + " " + n); return lines.join("\n") + "\n";
  }

  // the loop in words, from the commander's own record
  function loopSentence(rec) {
    const bits = [];
    const EV = { "cast.nc": "you cast a noncreature spell", "cast.is": "you cast an instant or sorcery", "cast.art": "you cast an artifact spell", "cast.any": "you cast a spell", "enter.art": "an artifact enters", "enter.tok": "a token enters", "sac.food": "you sacrifice a Food" };
    const OUT = (o) => o.kind === "tok" ? "make a " + (o.args[1] === "X" || o.args[1] === "M" ? "X/X" : o.args[1] + "/" + o.args[1]) + " token" : o.kind === "draw" ? "draw " + o.args[0] : o.kind === "mana" ? "add " + o.args[0] + " mana" : o.kind === "dmg" ? "deal " + o.args[0] + " damage" : o.kind === "grow" ? "grow +" + o.args[0] : o.kind === "food" ? "make " + o.args[0] + " Food" : o.kind;
    for (const t of rec.on) bits.push("each time " + (EV[t.ev] || t.ev) + ": " + t.outs.map(OUT).join(", "));
    for (const [k, w] of [["upk", "each upkeep"], ["cmb", "each combat"], ["etb", "when it enters"]]) if (rec[k].length) bits.push(w + ": " + rec[k].map(OUT).join(", "));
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
  const api = { loopSentence, jobOf, normCard, prepare, buildDeck, toMoxfield, toForge, isLandCard };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LoopPipeline = api;
})(typeof window !== "undefined" ? window : globalThis);
