// prefilter.js <cards json>: how many cards a collection holds, and how many have text worth reading (a trigger, a repeating ability,
// a scaling number, a cost cut) against plain ones (a spell that just does one thing). Plain cards need no engine record.
const fs = require("fs");
const cards = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const seen = new Set(); let lands = 0, plain = 0, read = 0, tokens = 0; const sample = [];
const KEY = /\b(whenever|at the beginning of|each time|for each|equal to the number|where x is|costs? \{?\d?\}? ?less|can't be blocked|trample|you may cast|without paying|copy|create|draw|add \{|untap|double|additional time|instead)\b|\{t\}:|\{\d\}.*:/i;
for (const c of cards) {
  if (seen.has(c.name)) continue; seen.add(c.name);
  const f = c.card_faces || [], t = (c.oracle_text || f.map((x) => x.oracle_text).join(" ")).replace(/\([^)]*\)/g, "");
  if (/Land/.test(c.type_line || "") && !/Creature/.test(c.type_line || "")) { lands++; continue; }
  if (KEY.test(t)) { read++; tokens += Math.ceil(t.length / 4); if (sample.length < 3) sample.push(c.name); } else plain++;
}
console.log("unique cards", seen.size, "| lands", lands, "| need reading", read, "| plain", plain, "| oracle text to read: about", Math.round(tokens / 1000) + "k tokens");
