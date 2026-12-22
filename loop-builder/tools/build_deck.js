// build_deck.js <cards json> <records> <commander> <reference.dck> <out.dck> <support names, ;-separated> <pool deck>... : run the search builder on the
// cards of the pool decks (plus the reference deck's cards) and compare the result with the reference deck. GAMES and ROUNDS env set the search size.
const fs = require("fs"), path = require("path");
const Sim = require("../engine/sim.js"), Build = require("../engine/build.js");
const [cardsFile, recFile, commander, refFile, outFile, supportArg, ...poolDecks] = process.argv.slice(2);
const cards = JSON.parse(fs.readFileSync(cardsFile, "utf8")), by = new Map(cards.map((c) => [c.name, c]));
const recs = Sim.parseRecords(fs.readFileSync(recFile, "utf8"));
const rd = (f) => fs.readFileSync(f, "utf8").split("\n").map((l) => (l.match(/^\d+ ([^|]*)/) || [])[1]).filter(Boolean).map((s) => s.trim());
const basic = /^(Island|Mountain|Plains|Swamp|Forest)$/;
function rec(name) {
  if (recs.has(name)) return recs.get(name);
  const c = by.get(name) || cards.find((x) => x.name.startsWith(name + " //")); if (!c) return null;
  const f = c.card_faces && c.card_faces[0];
  return Sim.plainRecord(name, c.cmc, c.type_line || (f && f.type_line), c.power ?? (f && f.power));
}
const names = [...new Set([refFile, ...poolDecks].flatMap(rd))].filter((n) => !basic.test(n) && n !== commander);
const pool = names.map(rec).filter((r) => r && !r.types.has("land"));
const support = supportArg.split(";").map((n) => pool.find((r) => r.name === n)).filter(Boolean);
const land = Sim.plainRecord("Land", 0, "Basic Land", 0), cmdr = recs.get(commander);
const refSet = new Set(rd(refFile)), refNon = [...refSet].filter((n) => { const c = rec(n); return c && !c.types.has("land") && n !== commander; });
const refLands = rd(refFile).length; // not used
const size = Number(process.env.SIZE || 62);
const t0 = Date.now();
const r = Build.build(pool, { games: Number(process.env.GAMES || 80), rounds: Number(process.env.ROUNDS || 3), size, land, support, commander: cmdr, seed: Number(process.env.SEED || 5) });
const chosen = r.deck.map((c) => c.name);
console.log("pool", pool.length, "support", support.length, "| search s", ((Date.now() - t0) / 1000).toFixed(0), "| swaps", r.log.length - 1);
console.log("overlap with the reference deck:", chosen.filter((n) => refSet.has(n)).length, "of", refNon.length);
const d99 = r.deck.concat(Array.from({ length: 99 - r.deck.length }, () => land));
const ev = (d) => { const e = Sim.evaluate(d, 1000, 3, { turns: 8, commander: cmdr }); return `T6 dmg ${e[5].dmg} | T8 dmg ${e[7].dmg} drawn ${e[7].drawn} cast ${e[7].cast} tokens ${e[7].tokens} free ${e[7].free}`; };
console.log("search deck:", ev(d99));
const refDeck = []; { let sec = ""; for (const l of fs.readFileSync(refFile, "utf8").split("\n")) { const s = l.match(/^\[(.*)\]/); if (s) { sec = s[1].toLowerCase(); continue; } const m = l.match(/^(\d+) ([^|]*)/); if (!m || sec === "commander" || sec === "metadata") continue; const n = m[2].trim(); for (let i = 0; i < +m[1]; i++) refDeck.push(basic.test(n) ? land : rec(n) || land); } }
console.log("reference  :", ev(refDeck));
fs.writeFileSync(outFile, `[metadata]\nName=${commander} S\n[Commander]\n1 ${commander}\n[Main]\n${chosen.map((n) => "1 " + n).join("\n")}\n${99 - chosen.length} Island\n`);
console.log("kept:", chosen.filter((n) => recs.has(n)).join("; "));
console.log("support:", support.map((r) => r.name).join("; "));
