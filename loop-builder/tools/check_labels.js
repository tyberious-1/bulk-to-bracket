// check_labels.js <input.txt (name | mv | type | power | oracle)> <labels.txt>: flag records that look under-read.
// A card whose text has a trigger or repeating ability but whose record has no on:/upk:/cmb:/etb:/hit:/act:/tap:/res: item goes to a second pass.
const fs = require("fs");
const inp = new Map(fs.readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean).map((l) => [l.split(" | ")[0], l]));
let flagged = 0, total = 0;
for (const l of fs.readFileSync(process.argv[3], "utf8").split("\n").filter((x) => x.trim() && x[0] !== "#")) {
  const [name, , type, spec] = l.split("|"); total++;
  const src = inp.get(name.trim()); if (!src) continue;
  const text = src.split(" | ").slice(4).join(" | ");
  const hasTrigger = /\b(whenever|at the beginning of|each time|\{T\}:|\{\d+\}[^.]*:)/i.test(text) || /\b(create|draw|add \{)/i.test(text);
  const hasItem = /(^|;)\s*(on:|upk:|cmb:|etb:|hit:|act:|tap:|res:|dbl:|red:|anth|pa:|haste:|stay)/.test(spec || "");
  if (hasTrigger && !hasItem && !/Land/.test(type)) { flagged++; console.log("REVIEW", name.trim(), "|", text.slice(0, 120)); }
}
console.error("records", total, "flagged for a second pass", flagged);
