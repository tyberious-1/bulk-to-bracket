// build_from_csv.js <ManaBox.csv> "<commander>" [out base] : build a Commander deck from a collection and write <out>.dck (Forge), <out>.txt (Moxfield) and a short report.
// Env: FORMAT=pauper, DECKS=1 (count cards in decks too), GAMES, ROUNDS, SEED, SIZE, MIN_CRE. Card data is fetched from Scryfall once (names only) into data/cards_cache.json.
// With no commander it lists the commanders the collection can build.
const fs = require("fs"), path = require("path");
const Coll = require("../engine/collection.js"), Pipe = require("../engine/pipeline.js");
const [csvFile, commander, outArg] = process.argv.slice(2);
if (!csvFile) { console.error('usage: node build_from_csv.js <ManaBox.csv> ["<commander>"] [out base]'); process.exit(1); }
const CACHE = path.join(__dirname, "../data/cards_cache.json");
const labels = new Map(fs.readFileSync(path.join(__dirname, "../data/labels.txt"), "utf8").split("\n").filter((l) => l.trim() && l[0] !== "#").map((l) => [l.split("|")[0].trim(), l]));
(async () => {
  const rows = Coll.parseCsv(fs.readFileSync(csvFile, "utf8"), { decks: !!process.env.DECKS });
  const names = [...new Set(rows.map((r) => r.name))];
  const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, "utf8")) : {};
  const need = names.filter((n) => !cache[n]);
  if (need.length) {
    console.error("fetching", need.length, "cards from Scryfall (names only)");
    for (let i = 0; i < need.length; i += 75) {
      const res = await fetch("https://api.scryfall.com/cards/collection", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "loop-builder/1.0" }, body: JSON.stringify({ identifiers: need.slice(i, i + 75).map((name) => ({ name })) }) });
      if (!res.ok) throw new Error("Scryfall " + res.status);
      const data = await res.json();
      for (const c of data.data || []) { const n = Pipe.normCard(c); cache[c.name.split(" // ")[0]] = n; cache[c.name] = n; }
      await new Promise((r) => setTimeout(r, 110));
    }
    fs.writeFileSync(CACHE, JSON.stringify(cache));
  }
  // rarity of the printing owned (Pauper needs a common)
  const rar = new Map(); for (const r of rows) { const o = rar.get(r.name); if (!o || (o !== "common" && r.rarity === "common")) rar.set(r.name, r.rarity); }
  const cards = names.map((n) => cache[n]).filter(Boolean).map((c) => Object.assign({}, c, { rarity: rar.get(c.name.split(" // ")[0]) || c.rarity }));
  console.error("collection:", rows.length, "rows,", names.length, "different cards,", cards.length, "found");
  const pauper = process.env.FORMAT === "pauper";
  if (!commander) {
    const list = cards.filter((c) => (pauper ? c.rarity === "uncommon" && /Creature/.test(c.type_line) : /Legendary (?:\w+ )*Creature/.test(c.type_line)) && c.legal).map((c) => c.name).sort(); console.log(list.join("\n")); return;
  }
  const t0 = Date.now();
  const prep = Pipe.prepare(cards, labels, commander, { format: process.env.FORMAT, partner: process.env.PARTNER || undefined });
  console.error("pool", prep.pool.length, JSON.stringify(prep.notes));
  const built = Pipe.buildDeck(prep, { games: Number(process.env.GAMES || 80), rounds: Number(process.env.ROUNDS || 3), seed: Number(process.env.SEED || 5), size: Number(process.env.SIZE || 62), minCreatures: process.env.MIN_CRE ? Number(process.env.MIN_CRE) : undefined });
  const base = outArg || path.join(process.cwd(), commander.split(",")[0].replace(/[^\w]+/g, "_"));
  fs.writeFileSync(base + ".dck", Pipe.toForge(prep, built, "LB")); fs.writeFileSync(base + ".txt", Pipe.toMoxfield(prep, built));
  console.log("built in", ((Date.now() - t0) / 1000).toFixed(0), "s | spells", built.names.length, "| lands", built.lands.length, "| score", built.score.toFixed(1));
  { const nm = [commander].concat(built.names, [...built.landCounts.keys()].filter((n) => !/^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(n))), fr = (n) => n.split(" // ")[0];
    const md = ["# " + commander, "", ...nm.map((n) => "- [" + n + "](https://scryfall.com/search?q=" + encodeURIComponent('!"' + fr(n) + '"') + ")")];
    for (let i = 0; i < nm.length; i += 20) md.push("", "Grid " + (i + 1) + "-" + Math.min(nm.length, i + 20) + ": https://scryfall.com/search?as=grid&order=name&q=" + encodeURIComponent(nm.slice(i, i + 20).map((n) => '!"' + fr(n) + '"').join(" or ")));
    fs.writeFileSync(base + ".links.md", md.join("\n") + "\n"); }
  console.log("files:", base + ".dck", base + ".txt", base + ".links.md");
  console.log(built.names.join("; "));
})();
