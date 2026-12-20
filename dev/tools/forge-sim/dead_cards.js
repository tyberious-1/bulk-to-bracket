// dead_cards.js <log>... --deck <fragment> [--cards <card json>[,<card json>]] [--min <own turns>=2] [--list]
// Which permanents a deck CAST and then never used (Seth 2026-12-19: "note dead cards in play and determine why they are dead").
// Per game, a nonland permanent spell the deck cast counts as dead when it stayed on the battlefield for at least --min of its
// controller's own turns after the cast turn and the log shows nothing from it: no attack, no block, no damage dealt, no mana,
// no activation, no trigger after the cast turn. "ETB only" = its only trigger came on the turn it was cast (an enter effect).
// The log has no line for a static ability working (anthems, cost cuts, "creatures you control have ..."), so cards whose text
// is only static are tagged [static] and their "dead" count says nothing; read those by hand. Tokens are not tracked.
// Instants and sorceries are skipped (resolving is their whole job). Types and text come from the card json files (Scryfall
// arrays, e.g. work/owned_dec16.json and work/precon_cards.json); a card missing from them is treated as a permanent and
// tagged [?]. Pools all logs given. --list prints, per dead game, the turns the card sat in play.
// Why a card is dead is the reader's job: this prints the card's text next to the counts so the reason can be read off it.
const fs = require("fs");
const path = require("path");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const deck = opt("--deck");
const cardFiles = (opt("--cards", "") || "").split(",").filter(Boolean);
const minTurns = +opt("--min", "2");
const list = args.includes("--list"); if (list) args.splice(args.indexOf("--list"), 1);
if (!deck || !args.length) { console.error("usage: node dead_cards.js <log>... --deck <fragment> [--cards a.json,b.json] [--min 2] [--list]"); process.exit(1); }
const W = path.join(__dirname, "work");
if (!cardFiles.length) for (const f of ["owned_dec16.json", "precon_cards.json"]) if (fs.existsSync(path.join(W, f))) cardFiles.push(path.join(W, f));
const cards = new Map();
for (const f of cardFiles) for (const c of JSON.parse(fs.readFileSync(f, "utf8"))) {
  const text = c.oracle_text || (c.card_faces || []).map((x) => x.oracle_text).join("\n");
  const type = c.type_line || (c.card_faces || [])[0]?.type_line || "";
  const v = { type, text: text || "" };
  cards.set(c.name, v); if (c.name.includes(" // ")) cards.set(c.name.split(" // ")[0], v);
  // each face under its own name too: an adventure half ("Bring to Life", a sorcery) is cast by its own name
  for (const f of c.card_faces || []) if (f.name && !cards.has(f.name)) cards.set(f.name, { type: f.type_line || "", text: f.oracle_text || "" });
}
const kind = (name) => {
  const c = cards.get(name); if (!c) return "?";
  const t = c.text.replace(/\([^)]*\)/g, "").toLowerCase();
  const k = [];
  if (/\b(whenever|at the beginning|when )/.test(t)) k.push("trigger");
  if (/^[^"\n]*\{[^}]+\}[^"\n]*:/m.test(t) || /^(equip|crew|ninjutsu|boast)/m.test(t)) k.push("activated");
  if (!k.length) k.push(/creature/i.test(c.type) ? "body" : "static");
  return k.join("+");
};
const isPermanentSpell = (name) => { const c = cards.get(name); return !c || !/\b(Instant|Sorcery)\b/.test(c.type) && !/\bLand\b/.test(c.type.split("//")[0]); };

const stats = new Map(); // card -> {cast, dead, etbOnly, sat:[]}
const rowOf = (n) => { if (!stats.has(n)) stats.set(n, { cast: 0, dead: 0, etbOnly: 0, sat: [] }); return stats.get(n); };
let games = 0;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const file of args) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  let g = null;
  const finish = () => {
    if (!g || !g.me) { g = null; return; }
    games++;
    for (const [name, p] of g.perms) {
      const r = rowOf(name); r.cast++;
      const end = p.leftAt ?? g.myTurns;
      const satTurns = end - p.castAt; // own turns it stayed after the cast turn
      const used = p.acts.filter((t) => t > p.castAt || p.nonTrigger.includes(t));
      if (satTurns >= minTurns && used.length === 0) {
        if (p.acts.length) r.etbOnly++; else r.dead++;
        r.sat.push(`${path.basename(file)} g${g.n} own T${p.castAt}-${p.leftAt ?? "end"}`);
      }
    }
    g = null;
  };
  let n = 0;
  for (const line of lines) {
    let m;
    if ((m = line.match(/^Turn: Turn (\d+) \((.*)\)$/))) {
      if (m[1] === "1") { finish(); n++; g = { n, me: null, myTurns: 0, perms: new Map(), mine: false }; }
      if (!g) continue;
      if (!g.me && m[2].includes(deck)) g.me = m[2];
      g.mine = m[2] === g.me; if (g.mine) g.myTurns++;
      continue;
    }
    if (!g) continue;
    if (/^Game Result:/.test(line)) { finish(); continue; }
    if (!g.me) { const p = line.match(/Ai\(\d+\)-([^ ].*?) (cast|activated|triggered) /); if (p && p[1].includes(deck)) g.me = "Ai(" + line.match(/Ai\((\d+)\)/)[1] + ")-" + p[1]; else continue; }
    const t = g.myTurns;
    const me = esc(g.me.replace(/^Ai\(\d+\)-/, ""));
    if ((m = line.match(new RegExp(`^Add To Stack: Ai\\(\\d+\\)-${me} cast (.+?)( targeting .*)?$`)))) {
      const name = m[1].trim();
      if (isPermanentSpell(name) && !g.perms.has(name)) g.perms.set(name, { castAt: t, leftAt: null, acts: [], nonTrigger: [] });
      continue;
    }
    if ((m = line.match(new RegExp(`^Add To Stack: Ai\\(\\d+\\)-${me} (activated|triggered) (.+?)( targeting .*)?$`)))) {
      const p = g.perms.get(m[2].trim()); if (p) { p.acts.push(t); if (m[1] === "activated") p.nonTrigger.push(t); }
      continue;
    }
    if ((m = line.match(new RegExp(`^Combat: Ai\\(\\d+\\)-${me} assigned (.+?) \\(\\d+\\) to (attack|block)`)))) {
      const p = g.perms.get(m[1]); if (p) { p.acts.push(t); p.nonTrigger.push(t); }
      continue;
    }
    if ((m = line.match(/^(?:Damage|Mana): (.+?) \(\d+\) /))) {
      const p = g.perms.get(m[1]); if (p && p.leftAt === null) { p.acts.push(t); p.nonTrigger.push(t); }
      continue;
    }
    if ((m = line.match(/^Zone Change: (.+?) \(\d+\) was put into .* from Battlefield/))) {
      const p = g.perms.get(m[1]); if (p && p.leftAt === null) p.leftAt = t;
      continue;
    }
    // Shuffles and bounces do not always get a Zone Change line (Chaos Warp: "Shuffle Training Regimen (65) into its owner's library").
    for (const x of line.matchAll(/(?:Shuffle|Return|Put|put|return|shuffle) ([^\[\]()]+?) \(\d+\) (?:into|to|on)(?: the)? (?:top |bottom )?(?:of )?its owner's/g)) {
      const p = g.perms.get(x[1].trim()); if (p && p.leftAt === null) p.leftAt = t;
    }
  }
  finish();
}
console.log(`dead_cards: deck "${deck}", ${games} games, dead = in play ${minTurns}+ own turns after the cast turn with no logged action`);
console.log("card".padEnd(38), "cast", "dead", "etb-only", "kind".padEnd(16), "text");
const rows = [...stats].filter(([, r]) => r.dead + r.etbOnly > 0).sort((a, b) => (b[1].dead + b[1].etbOnly) - (a[1].dead + a[1].etbOnly));
for (const [name, r] of rows) {
  const c = cards.get(name);
  console.log(name.slice(0, 38).padEnd(38), String(r.cast).padStart(4), String(r.dead).padStart(4), String(r.etbOnly).padStart(8), ("[" + kind(name) + "]").padEnd(16), (c ? c.text.replace(/\n/g, " | ") : "").slice(0, 110));
  if (list) for (const s of r.sat) console.log("    " + s);
}
const live = [...stats].filter(([, r]) => r.dead + r.etbOnly === 0).length;
console.log(`${live} other permanents cast did something every game they stayed ${minTurns}+ turns (or left sooner).`);
