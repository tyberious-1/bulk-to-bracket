// deck_overlap.js <reference.dck> <built.dck> [--basics]: how many of a hand-built deck's cards a built deck also holds.
// The hand-built list is the answer key (Seth 2026-12-21: his Saheeli list made the most Thopters; the app's build shared 40 of 71).
// Prints shared / reference nonbasic count, then the cards the builder missed and the cards it added.
const fs = require("fs");
const rd = (f) => { const m = new Map(); for (const l of fs.readFileSync(f, "utf8").split("\n")) { const x = l.match(/^(\d+) ([^|]*)/); if (x) m.set(x[2].trim(), +x[1]); } return m; };
const [ref, built] = [rd(process.argv[2]), rd(process.argv[3])];
const basic = (n) => /^(Island|Mountain|Plains|Swamp|Forest|Wastes)$/.test(n);
const rn = [...ref.keys()].filter((n) => !basic(n)), bn = [...built.keys()].filter((n) => !basic(n));
const shared = rn.filter((n) => built.has(n));
console.log(`shared ${shared.length} of ${rn.length} nonbasic (built deck has ${bn.length})`);
if (!process.argv.includes("--quiet")) {
  console.log("missed: " + rn.filter((n) => !built.has(n)).join("; "));
  console.log("added:  " + bn.filter((n) => !ref.has(n)).join("; "));
}
