// autofix_labels.js <input texts (in_*.txt format) dir or file...> -- labels.txt out.txt
// Usage: node autofix_labels.js <labels.txt> <out.txt> <input.txt>...
// Fills what a model labeller tends to skip, from the card text alone: for an instant or sorcery with no res: item, what resolving does
// (draw N, make tokens, add mana, damage to a player); for a creature, artifact or enchantment with no etb: item, the same from "When this ... enters".
// Never overwrites an item the labeller wrote; only adds a missing res:/etb: group.
const fs = require("fs");
const [labFile, outFile, ...inputs] = process.argv.slice(2);
const text = new Map();
for (const f of inputs) for (const l of fs.readFileSync(f, "utf8").split("\n").filter(Boolean)) { const p = l.split(" | "); text.set(p[0].trim(), p.slice(4).join(" | ")); }
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, x: "X" };
const n = (w) => (NUM[String(w).toLowerCase()] ?? (Number(w) || 1));
function effects(t) {
  const outs = [];
  const d = t.match(/\b[Dd]raw (a|one|two|three|four|five|\d+) cards?\b/);
  if (d && !/target (player|opponent) draws/i.test(t)) outs.push("draw:" + n(d[1]));
  const tk = [...t.matchAll(/[Cc]reate (a|an|one|two|three|four|five|\d+|X)(?: tapped)?(?: (\d+)\/(\d+))?[^./]*?\btokens?\b/g)];
  for (const m of tk) {
    const seg = m[0];
    if (/Treasure/.test(seg)) outs.push("mana:" + n(m[1]));
    else if (/Food/.test(seg)) outs.push("food:" + n(m[1]));
    else if (/Clue|Blood|Powerstone|Map|Junk/.test(seg)) continue;
    else if (m[2]) outs.push(`tok:${n(m[1])}:${m[2]}:${/artifact/.test(seg) ? "a" : ""}${/haste/.test(t) ? "h" : ""}`);
  }
  const ad = t.match(/\bAdd ((?:\{[WUBRGC]\}){1,6})/);
  if (ad && !/\{T\}:/.test(t.slice(Math.max(0, ad.index - 8), ad.index))) outs.push("mana:" + (ad[1].match(/\{/g) || []).length);
  const dm = t.match(/deals? (\d+) damage to (?:any target|each opponent|target (?:player|opponent))/);
  if (dm) outs.push("dmg:" + dm[1]);
  return [...new Set(outs)];
}
const outLines = [];
let filled = 0;
for (const l of fs.readFileSync(labFile, "utf8").split("\n")) {
  if (!l.trim() || l[0] === "#") { outLines.push(l); continue; }
  const p = l.split("|"); const name = p[0].trim(), types = p[2] || "", spec = (p[3] || "").trim();
  const t = text.get(name); if (!t || /Land/.test(types) && !/C/.test(types)) { outLines.push(l); continue; }
  const items = spec.split(";").map((s) => s.trim()).filter(Boolean);
  const has = (k) => items.some((s) => s.startsWith(k + ":"));
  if (/[IS]/.test(types) && !has("res") && !has("act")) {
    const o = effects(t); if (o.length) { items.push("res:" + o.join(",")); filled++; }
  } else if (/[CAE]/.test(types) && !has("etb")) {
    const m = t.match(/When(?:ever)? (?:this \w+|[A-Z][\w',-]*(?: [A-Z][\w',-]*)*) enters[^,]*, ([^.]*)/);
    if (m) { const o = effects(m[1]); if (o.length) { items.push("etb:" + o.join(",")); filled++; } }
  }
  // planeswalkers: the first non-negative loyalty ability runs every turn (upk:)
  if (/W/.test(types) && !has("upk")) {
    for (const m of t.matchAll(/(?:^|\/ )([+\u2212-]?\d+|0): ([^/]*)/g)) { if (m[1][0] === "-" || m[1][0] === "\u2212") continue; const o = effects(m[2]); if (o.length) { items.push("upk:" + o.join(",")); filled++; break; } }
  }
  // delve: about three cards come out of the graveyard by the time it is cast
  if (/\bDelve\b/.test(t) && !has("cost")) { items.push("cost:" + Math.max(1, Number(p[1]) - 3)); filled++; }
  p[3] = items.join(";"); outLines.push(p.slice(0, 4).join("|"));
}
fs.writeFileSync(outFile, outLines.join("\n") + "\n"); console.error("records", outLines.length, "filled", filled);
