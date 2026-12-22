// build_tellah.js: run the search builder on a Tellah pool (cards of the real deck and the builder decks, 139 nonland cards) and
// compare the result with the friend's real deck (overlap and goldfish numbers). Usage: node tools/build_tellah.js [games] [rounds]
const fs = require("fs");
const Sim = require("../engine/sim.js"), Build = require("../engine/build.js");
const W = "/home/banjobulba/xpwd/bulk-to-bracket/dev/tools/forge-sim/work/";
const cards = JSON.parse(fs.readFileSync(W + "owned_tellah_clean.json", "utf8")), by = new Map(cards.map((c) => [c.name, c]));
const recs = Sim.parseRecords(fs.readFileSync(__dirname + "/../data/records_tellah.txt", "utf8"));
const rd = (f) => fs.readFileSync(f, "utf8").split("\n").map((l) => (l.match(/^\d+ ([^|]*)/) || [])[1]).filter(Boolean).map((s) => s.trim());
const names = [...new Set([...rd(W + "decks/Friend_Tellah.dck"), ...rd(W + "builder_eval/cardreader_base/tellah_on.dck"), ...rd(W + "builder_eval/cardreader_base/tellah_off.dck"), ...rd(W + "saheeli_ai/app/Tellah_app.dck")])].filter((n) => !/^(Island|Mountain)$/.test(n));
function rec(name) {
  if (recs.has(name)) return recs.get(name);
  const c = by.get(name) || cards.find((x) => x.name.startsWith(name + " //")); if (!c) return null;
  const f = c.card_faces && c.card_faces[0];
  return Sim.plainRecord(name, c.cmc, c.type_line || (f && f.type_line), c.power ?? (f && f.power));
}
const pool = names.map(rec).filter((r) => r && !r.types.has("land") && r.name !== "Tellah, Great Sage");
const supportNames = ["Chaos Warp", "Fire Magic", "Thunder Magic", "Mana Sculpt", "Blasphemous Act", "Zuko's Exile", "Broadside Barrage", "Volcanic Spite"];
const support = supportNames.map((n) => pool.find((r) => r.name === n)).filter(Boolean);
const land = Sim.plainRecord("Land", 0, "Basic Land", 0), cmdr = recs.get("Tellah, Great Sage");
const GAMES = Number(process.argv[2] || 120), ROUNDS = Number(process.argv[3] || 3);
const real = rd(W + "decks/Friend_Tellah.dck").filter((n) => !/^(Island|Mountain)$/.test(n));
const realSet = new Set(real);
const t0 = Date.now();
const r = Build.build(pool, { games: GAMES, rounds: ROUNDS, size: 62, land: land, support, commander: cmdr, seed: 5 });
console.log("pool", pool.length, "support", support.length, "| search seconds", ((Date.now() - t0) / 1000).toFixed(0), "| swaps", r.log.length - 1, "| score", r.score.toFixed(1));
const chosen = r.deck.map((c) => c.name);
const realNonland = [...realSet].filter((n) => { const c = rec(n); return c && !c.types.has("land"); });
console.log("overlap with the friend's real deck (nonland):", chosen.filter((n) => realSet.has(n)).length, "of", realNonland.length);
const deck99 = r.deck.concat(Array.from({ length: 99 - r.deck.length }, () => land));
for (const [label, d] of [["search deck", deck99]]) {
  const ev = Sim.evaluate(d, 1000, 3, { turns: 8, commander: cmdr }), t6 = ev[5], t8 = ev[7];
  console.log(label.padEnd(12), "T6 dmg", t6.dmg, "| T8 dmg", t8.dmg, "drawn", t8.drawn, "cast", t8.cast, "tokens", t8.tokens, "free", t8.free);
}
console.log("in the search deck:", chosen.filter((n) => recs.has(n)).join("; "));
fs.writeFileSync(W + "loop_builder_tellah.dck", "[metadata]\nName=Tellah, Great Sage\n[Commander]\n1 Tellah, Great Sage\n[Main]\n" + chosen.map((n) => "1 " + n).join("\n") + "\n37 Island\n");
