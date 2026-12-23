// audit_deck.js <deck.txt|.dck> "<Commander>" [cards json]: does the deck contain what the commander's own text talks about?
// Reads the commander's text for things it cares about (creature types, tokens, counters, Food/Treasure/Clue, sacrifice, graveyard, life, draw, discard, equipment, auras, artifacts, enchantments, instants/sorceries, lands, flying/keywords),
// then counts deck cards that make or use each one. A topic the commander names with fewer than MIN deck cards is flagged.
const fs = require("fs"), path = require("path"), Pipe = require("../engine/pipeline.js");
const [deckFile, commander, json] = process.argv.slice(2);
let cache = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/cards_cache.json"), "utf8"));
if (json) { cache = {}; for (const c of JSON.parse(fs.readFileSync(json, "utf8"))) cache[c.name] = Pipe.normCard(c); }
const cmd = cache[commander]; if (!cmd) { console.error("commander not in card data"); process.exit(1); }
const names = fs.readFileSync(deckFile, "utf8").split("\n").map((l) => (l.match(/^\d+ ([^|(]*?)(?: \(Commander\))?\s*$/) || [])[1]).filter(Boolean).filter((n) => n !== commander);
const deck = names.map((n) => cache[n]).filter(Boolean).filter((c) => !/\bLand\b/.test(c.type_line.split("//")[0]) || /Creature/.test(c.type_line));
const T = (c) => c.oracle_text.replace(/\([^)]*\)/g, ""), ct = T(cmd);
const topics = require("../engine/themes.js").TOPICS;
const types = Pipe.typalOf(cmd, Pipe.creatureTypes(Object.values(cache)));
const MIN = Number(process.env.MIN || 6), out = [], flags = [];
for (const t of types) {
  const members = deck.filter((x) => { const first = x.type_line.split("//")[0]; return (first.split("—")[1] || "").split(/\s+/).includes(t) || (/Creature/.test(first) && /Changeling/.test(x.oracle_text)); });
  const row = `type ${t}: ${members.length} of ${deck.length} spells`; out.push(row); if (members.length < 10) flags.push(row + "  <-- commander names this type; a typal deck wants 20+");
}
for (const [name, re, uses] of topics) { if (!re.test(ct)) continue; const n = deck.filter(uses).length; out.push(`${name}: ${n} cards`); if (n < MIN) flags.push(`${name}: only ${n} cards, but the commander talks about it`); }
console.log(commander, "| deck spells", deck.length, "| commander text:", JSON.stringify(ct.slice(0, 160)));
console.log(out.join("\n"));
console.log(flags.length ? "FLAGS:\n  " + flags.join("\n  ") : "no flags");
