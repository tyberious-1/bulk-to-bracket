// build_from_json.js <owned scryfall json> "<commander>" <out base> : same pipeline as build_from_csv, from a Scryfall card array (the test collections under forge-sim/work).
const fs = require("fs"), path = require("path"), Pipe = require("../engine/pipeline.js");
const [file, commander, base] = process.argv.slice(2);
const labels = new Map(fs.readFileSync(path.join(__dirname, "../data/labels.txt"), "utf8").split("\n").filter((l) => l.trim() && l[0] !== "#").map((l) => [l.split("|")[0].trim(), l]));
const seen = new Set(), cards = [];
for (const c of JSON.parse(fs.readFileSync(file, "utf8"))) { if (seen.has(c.name)) continue; seen.add(c.name); cards.push(Pipe.normCard(c)); }
const prep = Pipe.prepare(cards, labels, commander, { format: process.env.FORMAT });
console.error("pool", prep.pool.length, JSON.stringify(prep.notes));
const built = Pipe.buildDeck(prep, { games: Number(process.env.GAMES || 60), rounds: Number(process.env.ROUNDS || 2), seed: Number(process.env.SEED || 5) });
fs.writeFileSync(base + ".dck", Pipe.toForge(prep, built, "LB")); fs.writeFileSync(base + ".txt", Pipe.toMoxfield(prep, built));
console.log("built", built.names.length, "spells", built.lands.length, "lands");
