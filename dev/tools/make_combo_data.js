// Builds js/analysis/combo-data.js: every two-card combo in Commander Spellbook's bulk file, with how the bracket rules treat it.
//
// Usage (from the repo root): node dev/tools/make_combo_data.js [variants.json.gz]
//   With no file it downloads the current one (about 37 MB) from json.commanderspellbook.com. Takes about 10 seconds plus the download.
// Terms: https://commanderspellbook.com/terms/#combo-data (free to reuse and ship, with credit and a link; do not sell the data).
//
// The reading follows Spellbook's own estimate_bracket (backend/spellbook/models/variant.py, 2027-01-01). Only pairs that need no
// third card are kept. Level 5: mass land denial. 4: a true two-card combo, endless turns, or control of every opponent. 3: a lock.
// 0: a judgement call, because the pair also needs a condition (a way to gain life) or its result only matters with other cards.
const fs = require("fs"), path = require("path"), zlib = require("zlib"), { Readable } = require("stream");

const BULK = "https://json.commanderspellbook.com/variants.json.gz";
const OUT = path.join(__dirname, "../../js/analysis/combo-data.js");

function comboLevel(variant) {
  const features = variant.produces.map((p) => p.feature);
  const makes = (pattern) => features.some((f) => pattern.test(f.name));
  const standalone = features.some((f) => f.status === "S");
  const contextual = standalone || features.some((f) => f.status === "C");
  // A piece that waits in the library is not a card you have to draw.
  const inLibrary = variant.uses.some((u) => u.zoneLocations.includes("L"));
  if (makes(/mass land denial/i)) return 5;
  if (standalone && (!variant.notablePrerequisites || inLibrary)) return 4;
  if (makes(/infinite turns/i) || makes(/control (of )?(all|each) opponents?\b/i)) return 4;
  if (makes(/\block\b/i)) return 3;
  return contextual ? 0 : null;
}

// The file is 850 MB unpacked, too big for one JSON.parse: cut out each object of the "variants" list by counting brackets.
async function readVariants(stream, onVariant) {
  let depth = 0, inString = false, escaped = false, parts = null;
  for await (const chunk of stream) {
    let from = 0;
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (c === 92) escaped = true;
        else if (c === 34) inString = false;
      } else if (c === 34) inString = true;
      else if (c === 123 || c === 91) {
        if (++depth === 3 && c === 123) { parts = []; from = i; }
      } else if (c === 125 || c === 93) {
        if (depth-- === 3 && c === 125 && parts) {
          const item = JSON.parse(Buffer.concat([...parts, chunk.subarray(from, i + 1)]).toString());
          if (item.uses && item.produces) onVariant(item);
          parts = null;
        }
      }
    }
    if (parts) parts.push(Buffer.from(chunk.subarray(from)));
  }
}

async function main() {
  const file = process.argv[2];
  const source = file ? fs.createReadStream(file) : Readable.fromWeb((await fetch(BULK)).body);
  const cards = new Map(), levels = { 5: [], 4: [], 3: [], 0: [] };
  let seen = 0;
  await readVariants(source.pipe(zlib.createGunzip()), (variant) => {
    seen++;
    if (variant.uses.length !== 2 || variant.requires.length || !variant.legalities.commander) return;
    if (variant.uses.some((u) => u.quantity !== 1)) return;
    const level = comboLevel(variant);
    if (level === null) return;
    for (const { card } of variant.uses) cards.set(card.id, card.name);
    // "c" marks a card that only combos as the commander.
    levels[level].push(variant.uses.map((u) => u.card.id + (u.mustBeCommander ? "c" : "")).sort((a, b) => parseInt(a) - parseInt(b)).join("-"));
  });
  if (seen < 50000) throw new Error(`only ${seen} combos read; the file is cut short or its shape changed`);

  const names = [...cards].sort((a, b) => a[0] - b[0]).map(([id, name]) => `${id}:${name}`);
  const pairs = Object.entries(levels).sort((a, b) => b[0] - a[0]).map(([level, list]) => `  ${level}: "${list.sort().join(" ")}"`);
  fs.writeFileSync(OUT, `// Made by dev/tools/make_combo_data.js on ${new Date().toISOString().slice(0, 10)}; do not edit by hand.
// Combo data from Commander Spellbook (https://commanderspellbook.com), used under its terms: keep this credit and link.
//
// Two-card combos by the lowest bracket that allows them; 0 is a judgement call. A pair is two of the card numbers below, and
// "c" means that card has to be the commander. The combo's page is commanderspellbook.com/combo/<pair without the c>.
const TWO_CARD_COMBO_CARDS = ${JSON.stringify(names.join("|"))};
const TWO_CARD_COMBO_PAIRS = {
${pairs.join(",\n")}
};
`);
  console.log(`${seen} combos read; kept ${Object.entries(levels).map(([k, v]) => `${v.length} at level ${k}`).join(", ")}; ${cards.size} cards; ${Math.round(fs.statSync(OUT).size / 1024)} KB`);
}

if (require.main === module) main();
module.exports = { comboLevel, readVariants };
