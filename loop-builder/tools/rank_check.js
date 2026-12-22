// rank_check.js <card json> <records file> <commander name> <deck.dck>...: play each deck alone (goldfish over hand-read records)
// and print damage, cards drawn and spells cast by turn 6 and 8. The check that matters: does the real deck rank above the builder's?
const fs = require("fs"), path = require("path");
const Sim = require("../engine/sim.js");
const [cardsFile, recFile, commanderName, ...decks] = process.argv.slice(2);
const cards = JSON.parse(fs.readFileSync(cardsFile, "utf8")), by = new Map(cards.map((c) => [c.name, c]));
const recs = Sim.parseRecords(fs.readFileSync(recFile, "utf8"));
const GAMES = Number(process.env.GAMES || 400);
function rec(name) {
  if (recs.has(name)) return recs.get(name);
  const c = by.get(name) || cards.find((x) => x.name.startsWith(name + " //"));
  if (!c) return Sim.plainRecord(name, 0, "Sorcery", 0);
  const f = c.card_faces && c.card_faces[0];
  return Sim.plainRecord(name, c.cmc, c.type_line || (f && f.type_line), c.power ?? (f && f.power));
}
function load(file) {
  const main = [], missing = [];
  let sec = "";
  for (const l of fs.readFileSync(file, "utf8").split("\n")) {
    const s = l.match(/^\[(.*)\]/); if (s) { sec = s[1].toLowerCase(); continue; }
    const m = l.match(/^(\d+) ([^|]*)/); if (!m || sec === "commander" || sec === "metadata") continue;
    const name = m[2].trim();
    for (let i = 0; i < Number(m[1]); i++) {
      if (/^(Island|Mountain|Plains|Swamp|Forest)$/.test(name)) main.push(Sim.plainRecord(name, 0, "Basic Land", 0));
      else main.push(rec(name));
    }
  }
  return main;
}
const cmdr = recs.get(commanderName);
console.log("games", GAMES, "| commander", commanderName, cmdr ? "(read)" : "(NOT in records)");
for (const d of decks) {
  const deck = load(d);
  const nonland = deck.filter((c) => !c.types.has("land")), listed = nonland.filter((c) => c.listed).length;
  const ev = Sim.evaluate(deck, GAMES, 2, { turns: 8, commander: cmdr });
  const t6 = ev[5], t8 = ev[7];
  console.log(path.basename(path.dirname(d)) + "/" + path.basename(d).padEnd(18), "cards", deck.length, "lands", deck.length - nonland.length, "read", listed + "/" + nonland.length,
    "| T6 dmg", t6.dmg, "drawn", t6.drawn, "cast", t6.cast, "| T8 dmg", t8.dmg, "drawn", t8.drawn, "cast", t8.cast, "tokens", t8.tokens, "free", t8.free);
}
