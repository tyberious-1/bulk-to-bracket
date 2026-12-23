// gate.js <ManaBox.csv> ["<commander>" or "<commander> + <partner>" ...]: builds each commander (or pair) and checks the deck. PASS or FAIL per entry; exit 1 if any fails.
// Run this before saying the app works. Env: GAMES, ROUNDS (search effort), FORMAT=pauper, GATE_DIR (keep the decks), GATE_LIST=<file with one entry per line>.
// Checks: right card count (99, or 98 with two commanders), legal, inside the colour identity, no duplicates, 34-40 lands, then Pipe.audit:
// creature types the commander names, themes its text names, removal, ramp, creature count (each scaled to what the collection holds).
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const Pipe = require("../engine/pipeline.js");
const csv = process.argv[2]; let entries = process.argv.slice(3);
if (!csv) { console.error('usage: node gate.js <csv> ["<commander>" | "<commander> + <partner>" ...]'); process.exit(2); }
if (process.env.GATE_LIST) entries = fs.readFileSync(process.env.GATE_LIST, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
if (!entries.length) entries = ["Saheeli, Jewel of Avishkar", "Shelob, Child of Ungoliant", "Aatchik, Emerald Radian", "Mockingbird, Ace Agent", "Haru, Hidden Talent", "Zhao, Ruthless Admiral", "Glissa Sunslayer", "Kitt Kanto, Mayhem Diva", "Nadaar, Selfless Paladin", "Pia, Determined Rebuilder"];
const cache = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/cards_cache.json"), "utf8"));
const all = Object.values(cache).filter((c, i, a) => a.findIndex((x) => x.name === c.name) === i);
const tmp = process.env.GATE_DIR || fs.mkdtempSync(path.join(require("os").tmpdir(), "gate-"));
const isLand = (c) => /\bLand\b/.test(c.type_line.split("//")[0]) && !/Creature/.test(c.type_line.split("//")[0]);
const basics = /^(Island|Mountain|Plains|Swamp|Forest|Wastes)$/;
let failed = 0;
for (const entry of entries) {
  const [cm, partner] = entry.split(" + ").map((s) => s.trim());
  const base = path.join(tmp, entry.replace(/[^\w]+/g, "_"));
  const r = spawnSync("node", [path.join(__dirname, "build_from_csv.js"), csv, cm, base], { env: Object.assign({}, process.env, { GAMES: process.env.GAMES || "40", ROUNDS: process.env.ROUNDS || "2", PARTNER: partner || "" }), encoding: "utf8", maxBuffer: 1 << 26 });
  const warns = [], fails = [], c0 = cache[cm], c2 = partner ? cache[partner] : null;
  if (r.status !== 0 || !fs.existsSync(base + ".dck")) fails.push("build failed: " + ((r.stderr || "").trim().split("\n").slice(-1)[0] || "no output"));
  else {
    const dck = fs.readFileSync(base + ".dck", "utf8").split("\n"); let sec = "";
    const cmdLines = [], main = [];
    for (const l of dck) { const s = l.match(/^\[(.*)\]/); if (s) { sec = s[1].toLowerCase(); continue; } const m = l.match(/^(\d+) (.*)$/); if (!m) continue; if (sec === "commander") cmdLines.push(m[2]); else if (sec === "main") main.push([Number(m[1]), m[2]]); }
    const ncmd = partner ? 2 : 1;
    if (cmdLines.length !== ncmd) fails.push("commander section has " + cmdLines.length + " cards, expected " + ncmd);
    const total = main.reduce((s, e) => s + e[0], 0); if (total !== 100 - ncmd) fails.push("deck has " + total + " cards besides the commander(s), expected " + (100 - ncmd));
    const ident = [...new Set(c0.color_identity.concat(c2 ? c2.color_identity : []))], seen = new Set(), cards = [];
    for (const [n, name] of main) { if (basics.test(name)) continue; if (n > 1 || seen.has(name)) fails.push("duplicate: " + name); seen.add(name); const c = cache[name]; if (!c) fails.push("unknown card " + name); else cards.push(c); }
    for (const c of cards) { if (!c.color_identity.every((k) => ident.includes(k))) fails.push("outside colours: " + c.name); if (!c.legal) fails.push("not legal: " + c.name); }
    const landN = main.filter(([, nm]) => basics.test(nm) || (cache[nm] && isLand(cache[nm]))).reduce((s, e) => s + e[0], 0); if (landN < 34 || landN > 40) fails.push("lands " + landN);
    const a = Pipe.audit(c0, cards.filter((c) => !isLand(c)), all, { commander2Card: c2, format: process.env.FORMAT || "" });
    for (const f of a.flags) { if (/^Your collection is thin|^The builder could not read/.test(f)) warns.push(f); else fails.push(f); }
  }
  console.log((fails.length ? "FAIL " : "PASS ") + entry + (fails.length ? "  | " + fails.slice(0, 6).join("; ") : "") + (warns.length ? "  [warning: " + warns.join(" ").slice(0, 160) + "]" : ""));
  if (fails.length) failed++;
}
console.log(failed ? failed + " of " + entries.length + " FAILED" : "all " + entries.length + " passed");
process.exit(failed ? 1 : 0);
