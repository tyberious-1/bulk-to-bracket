// make_label_batches.js <cards json> <out dir> [batch size]: write input files (name | mv N | type | power N | oracle) for every non-land card whose text
// needs reading (same filter as prefilter.js) and that has no hand-read record yet. Output goes under work/ (git-ignored: it lists a collection).
const fs = require("fs"), path = require("path");
const [cardsFile, outDir, sizeArg] = process.argv.slice(2), SIZE = Number(sizeArg || 100);
const src = fs.readFileSync(path.join(__dirname, "prefilter.js"), "utf8");
const KEY = eval(src.match(/const KEY = (\/.*\/[a-z]*);/)[1]);
const done = new Set(); for (const f of fs.readdirSync(path.join(__dirname, "../data"))) if (/^records_.*\.txt$/.test(f)) for (const l of fs.readFileSync(path.join(__dirname, "../data", f), "utf8").split("\n")) if (l && l[0] !== "#") done.add(l.split("|")[0].trim());
if (process.env.SKIP_DIR) for (const f of fs.readdirSync(process.env.SKIP_DIR)) if (/^out_.*\.txt$/.test(f)) for (const l of fs.readFileSync(path.join(process.env.SKIP_DIR, f), "utf8").split("\n")) if (l) done.add(l.split("|")[0].trim());
const PREFIX = process.env.PREFIX || "in_";
const cards = JSON.parse(fs.readFileSync(cardsFile, "utf8")), seen = new Set(), rows = [];
for (const c of cards) {
  if (seen.has(c.name)) continue; seen.add(c.name);
  const f = c.card_faces || [], t = (c.oracle_text || f.map((x) => x.oracle_text).join(" // ")).replace(/\([^)]*\)/g, "").replace(/\n/g, " / ");
  const ty = c.type_line || (f[0] && f[0].type_line) || "";
  if (/Land/.test(ty) && !/Creature/.test(ty)) continue; if (done.has(c.name) || !KEY.test(t)) continue;
  const pw = c.power ?? (f[0] && f[0].power);
  rows.push(`${c.name} | mv ${c.cmc} | ${ty} | ${/Creature/.test(ty) ? "power " + pw : ""} | ${t}`);
}
fs.mkdirSync(outDir, { recursive: true });
for (let i = 0; i * SIZE < rows.length; i++) fs.writeFileSync(path.join(outDir, `${PREFIX}${String(i).padStart(3, "0")}.txt`), rows.slice(i * SIZE, (i + 1) * SIZE).join("\n") + "\n");
console.log("cards to label", rows.length, "batches", Math.ceil(rows.length / SIZE));
