// eval_deck.js <deck.dck> "<commander>" [games]: play a Forge .dck alone in the simulator with the labels and the card cache; print the numbers the search scores.
const fs = require("fs"), path = require("path"), Sim = require("../engine/sim.js"), Pipe = require("../engine/pipeline.js"), Lands = require("../engine/lands.js");
const [deckFile, commander, gamesArg] = process.argv.slice(2);
let cache = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/cards_cache.json"), "utf8"));
if (process.env.CARDS) { cache = {}; for (const c of JSON.parse(fs.readFileSync(process.env.CARDS, "utf8"))) cache[c.name] = Pipe.normCard(c); }   // CARDS=<scryfall json>: another collection
const labels = new Map(fs.readFileSync(path.join(__dirname, "../data/labels.txt"), "utf8").split("\n").filter((l) => l.trim() && l[0] !== "#").map((l) => [l.split("|")[0].trim(), l]));
const cards = Object.values(cache); const prep = Pipe.prepare(cards.map((c) => Object.assign({}, c, { legal: true, color_identity: ["W", "U", "B", "R", "G"] })), labels, commander, {});
const deck = [], missing = [];
const rec = (n) => { const c = cache[n]; if (!c) { missing.push(n); return null; } const line = labels.get(n); let r = line ? Sim.parseRecords(line).get(n) : null; const p = Sim.plainRecord(n, c.cmc, c.type_line, c.power, { mana_cost: c.mana_cost, produced_mana: c.produced_mana, oracle: c.oracle_text }); if (!r) return p; r.mv = c.cmc; r.pips = p.pips; r.types = p.types; if (r.types.has("creature") && !r.power) r.power = Number(c.power) || 0; return r; };
let sec = "";
for (const l of fs.readFileSync(deckFile, "utf8").split("\n")) {
  const s = l.match(/^\[(.*)\]/); if (s) { sec = s[1].toLowerCase(); continue; }
  const m = l.match(/^(\d+) ([^|]*)/); if (!m || sec === "commander" || sec === "metadata") continue;
  const n = m[2].trim(); const bc = { Island: "U", Mountain: "R", Plains: "W", Swamp: "B", Forest: "G", Wastes: "C" }[n];
  for (let i = 0; i < +m[1]; i++) { if (bc) deck.push(Sim.plainRecord("Basic " + bc, 0, "Basic Land", 0, { produced_mana: [bc] })); else { const r = rec(n); if (r) deck.push(r); } }
}
const cm = rec(commander); cm.pips = Sim.pipsOf(cache[commander].mana_cost);
const e = Sim.evaluate(deck, Number(gamesArg || 600), 3, { turns: 8, commander: cm, colors: true });
const t6 = e[5], t8 = e[7];
console.log(`${path.basename(deckFile)}: cards ${deck.length}${missing.length ? " (missing " + missing.length + ": " + missing.slice(0, 5).join(", ") + ")" : ""} | T6 dmg ${t6.dmg} T8 dmg ${t8.dmg} drawn ${t8.drawn} cast ${t8.cast} tokens ${t8.tokens} commander-triggers ${t8.ctrig} all-triggers ${t8.trig} board ${t8.board}`);
