// compare_deck.js <built.dck> <reference.dck>: how many nonland cards the two lists share (basic lands ignored; other lands counted apart).
const fs = require("fs");
const rd = (f) => { const m = new Map(); for (const l of fs.readFileSync(f, "utf8").split("\n")) { const x = l.match(/^(\d+) ([^|]*)/); if (x) m.set(x[2].trim(), Number(x[1])); } return m; };
const a = rd(process.argv[2]), b = rd(process.argv[3]), basic = /^(Island|Mountain|Plains|Swamp|Forest|Wastes)$/;
const names = [...a.keys()].filter((n) => !basic.test(n)); const shared = names.filter((n) => b.has(n));
console.log("built", names.length, "non-basic cards | shared with the reference", shared.length, "of", [...b.keys()].filter((n) => !basic.test(n)).length);
console.log("only in built:", names.filter((n) => !b.has(n)).join("; "));
console.log("only in reference:", [...b.keys()].filter((n) => !basic.test(n) && !a.has(n)).join("; "));
