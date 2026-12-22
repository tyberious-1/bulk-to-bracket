// pilot_score.js <key.txt> <labels.txt>: compare model-written records with the hand-read key. Features: type letters, mana value, power, and every
// ";" or "," separated spec item (event triggers and outputs). Prints exact-line match, feature precision/recall, and engine-card recall.
const fs = require("fs");
const rd = (f) => new Map(fs.readFileSync(f, "utf8").split("\n").filter((l) => l.trim() && l[0] !== "#").map((l) => [l.split("|")[0].trim(), l]));
const key = rd(process.argv[2]), got = rd(process.argv[3]);
const feats = (l) => { const p = l.split("|"); const f = new Set(["T:" + [...(p[2] || "")].sort().join(""), "M:" + Number(p[1])]); for (const it of (p[3] || "").split(/[;,]/)) { const s = it.trim().replace(/\s+/g, ""); if (s) f.add(s.replace(/^on:/, "on:")); } return f; };
let exact = 0, tp = 0, fp = 0, fn = 0, engN = 0, engOK = 0, miss = 0; const bad = [];
for (const [n, kl] of key) {
  const gl = got.get(n); if (!gl) { miss++; continue; }
  const k = feats(kl), g = feats(gl); let ok = true;
  for (const x of g) if (k.has(x)) tp++; else { fp++; ok = false; }
  for (const x of k) if (!g.has(x)) { fn++; ok = false; }
  if (ok) exact++;
  const isEng = /(^|;)(on:|upk:|cmb:|hit:|tap:|haste:|dbl:|act:|anth)/.test(kl.split("|")[3] || "");
  if (isEng) { engN++; const kk = [...k].filter((x) => /^(on:|upk:|cmb:|hit:|tap:)/.test(x)), gg = new Set([...g]); if (kk.every((x) => gg.has(x))) engOK++; else if (bad.length < 12) bad.push(kl + "\n   got " + gl); }
}
console.log("cards", key.size, "missing", miss, "| exact lines", exact, "(" + Math.round(100 * exact / key.size) + "%)", "| feature precision", (tp / (tp + fp)).toFixed(2), "recall", (tp / (tp + fn)).toFixed(2), "| engine cards with all triggers right", engOK + "/" + engN);
if (process.argv[4]) console.log(bad.join("\n"));
