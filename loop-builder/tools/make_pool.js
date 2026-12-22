// make_pool.js: write data/pools.js (the app's data) from the hand-read records and the card data files.
// Each pool = a commander, its records text, the plain cards the search may use (name, mana value, type line, power), a support list and a reference deck.
const fs = require("fs");
const W = "/home/banjobulba/xpwd/bulk-to-bracket/dev/tools/forge-sim/work/";
const rd = (f) => fs.readFileSync(f, "utf8").split("\n").map((l) => (l.match(/^\d+ ([^|]*)/) || [])[1]).filter(Boolean).map((s) => s.trim());
const basic = /^(Island|Mountain|Plains|Swamp|Forest)$/;
function pool(commander, owned, recFile, refDeck, others, support) {
  const cards = JSON.parse(fs.readFileSync(W + owned, "utf8")), by = new Map(cards.map((c) => [c.name, c]));
  const names = [...new Set([refDeck, ...others].flatMap((f) => rd(W + f)))].filter((n) => !basic.test(n) && n !== commander);
  const list = [];
  for (const n of names) {
    const c = by.get(n) || cards.find((x) => x.name.startsWith(n + " //")); if (!c) continue;
    const f = c.card_faces && c.card_faces[0];
    list.push({ name: n, mv: c.cmc, type: c.type_line || (f && f.type_line) || "", power: c.power ?? (f && f.power) ?? 0, mc: c.mana_cost || (f && f.mana_cost) || "" });
  }
  const lands = [], seen = new Set();
  for (const c of cards) { if (seen.has(c.name) || !/Land/.test(c.type_line || "") || /Creature|Basic/.test(c.type_line || "")) continue; seen.add(c.name); const fc = c.card_faces || []; lands.push({ name: c.name, type: c.type_line, produced: c.produced_mana || [], oracle: c.oracle_text || fc.map((x) => x.oracle_text).join(" ") }); }
  return { commander, records: fs.readFileSync(__dirname + "/../data/" + recFile, "utf8"), cards: list, lands, commanderCost: (by.get(commander) || {}).mana_cost || "", support, reference: rd(W + refDeck).filter((n) => !basic.test(n)) };
}
const pools = [
  pool("Tellah, Great Sage", "owned_tellah_clean.json", "records_tellah.txt", "decks/Friend_Tellah.dck", ["builder_eval/cardreader_base/tellah_on.dck", "builder_eval/cardreader_base/tellah_off.dck", "saheeli_ai/app/Tellah_app.dck"],
    ["Chaos Warp", "Fire Magic", "Thunder Magic", "Mana Sculpt", "Blasphemous Act", "Zuko's Exile", "Broadside Barrage", "Volcanic Spite"]),
  pool("Saheeli, Jewel of Avishkar", "owned_saheeli_clean.json", "records_saheeli.txt", "decks/Seth_Saheeli.dck", ["decks/Seth_SaheeliB.dck", "saheeli_ai/app/Saheeli_e.dck", "builder_eval/cardreader_base/saheeli_on.dck"],
    ["Mana Leak", "Stoic Rebuttal", "Disruption Protocol", "Izzet Charm", "Voltage Surge", "Chain Reaction", "Sweep the Skies", "Welding Sparks"])
];
fs.writeFileSync(__dirname + "/../data/pools.js", "window.LOOP_POOLS = " + JSON.stringify(pools) + ";\n");
console.log("wrote data/pools.js", pools.map((p) => p.commander + " " + p.cards.length + " cards").join("; "));
