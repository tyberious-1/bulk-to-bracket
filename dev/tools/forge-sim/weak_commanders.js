// weak_commanders.js <owned json>: mark owned commanders that can lead a deck but likely should not (Seth 2026-12-10, "could
// is not should"). For picking test commanders, not for the app. A commander is marked weak when nothing in its text repeats
// and grows with the deck: no "whenever" / "at the beginning" trigger, no activated ability, no static that changes what the
// 99 does (cast from somewhere, other X you control, spells you cast, creatures you control). Kai Winn is the exception
// shape: a trigger that only fires on an opponent's choice ("an opponent casts a spell with the chosen name").
// A commander whose only ability is a strong enter effect is not weak: the deck repeats it (Seth, Etali). Listed apart.
// Prints weak commanders with the reason; --names prints names only (one per line, to skip in random picks).
const fs = require("fs");
const [file, flag] = process.argv.slice(2);
if (!file) { console.error("usage: node weak_commanders.js <owned json> [--names]"); process.exit(1); }
const cards = JSON.parse(fs.readFileSync(file, "utf8"));
const textOf = (c) => (c.oracle_text || (c.card_faces || []).map((f) => f.oracle_text).join("\n")).toLowerCase().replace(/\([^)]*\)/g, "");
const seen = new Set();
let n = 0;
const weak = [], blink = [];
const SETH_WEAK = new Set(["Hakoda, Selfless Commander"]);
for (const c of cards) {
  if (!/Legendary/.test(c.type_line || "") || !/Creature/.test(c.type_line || "") || seen.has(c.name)) continue;
  seen.add(c.name); n++;
  // Seth's grades win over the rule (2026-12-10): Hakoda passes it (casts Allies off the top) but is an engine with no
  // payoff that needs more Allies than the collection has: "best in the 99".
  if (SETH_WEAK.has(c.name)) { weak.push([c.name, "(Seth: best in the 99)"]); continue; }
  // Lines that are the card's own (keywords, partner text and the like are not abilities that steer the 99).
  const lines = textOf(c).split("\n").map((l) => l.trim()).filter((l) => l && !/^(partner|choose a background|friends forever)/.test(l));
  const repeats = lines.filter((l) =>
    (/\b(whenever|at the beginning of)\b/.test(l) && !/^when [^,]* enters,/.test(l) && !/an opponent casts a spell with the chosen name/.test(l)) ||
    /^[^"]*:/.test(l) && /\{[^}]+\}|sacrifice|discard|tap|exile/.test(l.split(":")[0]) ||
    /\btwice that many\b|\bwould [^.]*, [^.]*instead\b/.test(l) ||
    /\byou may (cast|play)\b|\bother [a-z ]+ you control\b|\bspells you cast\b|\b(each )?creatures? you control (gets?|have|has)\b|\byou control (get|have)\b/.test(l));
  if (repeats.length) continue;
  // Seth (Etali): a really good enter effect is a plan when the deck repeats it (blink, flicker, recursion). Read as good:
  // it scales with the table or the board, steals, or casts for free.
  const bigEtb = lines.find((l) => /^(?:[^—]+— )?when [^,]* enters/.test(l) && /each opponent|for each|gain control|without paying/.test(l));
  if (bigEtb) { blink.push([c.name, bigEtb.slice(0, 110)]); continue; }
  weak.push([c.name, lines.join(" / ").slice(0, 110) || "(no text)"]);
}
if (flag === "--names") console.log(weak.map((w) => w[0]).join("\n"));
else { for (const [name, t] of weak) console.log(name.padEnd(36), t); console.log(`\n${weak.length} of ${n} owned commanders marked weak`);
  console.log(`\nStrong enter effect: leads a blink deck that repeats it (${blink.length})`); for (const [name, t] of blink) console.log(name.padEnd(36), t); }
