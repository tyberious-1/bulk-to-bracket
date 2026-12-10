// cut_check.js <deck.dck> [<owned json>]: which cards in a built deck "just don't make sense" (Seth 2026-12-10), read from
// the cards' own text against the commander's text and the rest of the deck. For finding edits, not for the app.
// Answer key: Seth's Depala cuts (Haliya, Hotshot Mechanic, Interface Ace, Astor -> Dwarves). Rules, per nonland card:
//   uses     ways the commander uses the card: its filter (a dig or cast from the top keeps only some cards: Depala keeps
//            Dwarves and Vehicles, Hakoda casts Allies) and its anthems ("other Dwarves you control get +1/+1")
//   NEED     a condition the deck cannot meet: a creature type it names (Time to Reflect: "blocked by a Zombie") with
//            fewer than 3 in the deck; instant/sorcery triggers with fewer than 10 such spells; attacking alone when the
//            commander never says alone
//   REPEAT   repeats the commander's own job: a crew helper when the commander is the Vehicle engine; a dig for the
//            same cards the commander's own filter finds (Astor for Depala)
//   FIGHT    fights the plan: a second creature wipe when the commander rewards creatures
//   miss     the commander's filter misses it (a wasted reveal or a stalled top card), it has no use above and it is not
//            removal or ramp. Weaker than a flag: the deck needs some of these.
// Default owned json: dev/tools/forge-sim/work/owned_dec7.json (Scryfall cards; card text and types come from it).
const fs = require("fs");
const path = require("path");
const [deckFile, ownedArg] = process.argv.slice(2);
if (!deckFile) { console.error("usage: node cut_check.js <deck.dck> [<owned json>]"); process.exit(1); }
const owned = JSON.parse(fs.readFileSync(ownedArg || path.join(__dirname, "work", "owned_dec7.json"), "utf8"));
const byName = new Map();
for (const c of owned) { byName.set(c.name, c); byName.set(c.name.split(" // ")[0], c); }
const catalog = fs.readFileSync(path.join(__dirname, "../../../js/analysis/catalog-data.js"), "utf8");
const TYPES = new Set(JSON.parse(catalog.match(/CATALOG_CREATURE_TYPES = new Set\((\[[^\]]*\])/)[1]));

// ---- deck ----
let section = "", commander = null; const cards = [];
for (const line of fs.readFileSync(deckFile, "utf8").split("\n")) {
  const s = line.trim();
  if (/^\[.*\]$/.test(s)) { section = s.toLowerCase(); continue; }
  const m = s.match(/^(\d+)\s+(.+?)(?:\|.*)?$/);
  if (!m) continue;
  const card = byName.get(m[2].trim());
  if (!card) { console.error("not in owned json: " + m[2]); continue; }
  if (section === "[commander]") commander = card; else cards.push(card);
}
const textOf = (c) => (c.oracle_text || (c.card_faces || []).map((f) => f.oracle_text).join("\n") || "").toLowerCase().replace(/\([^)]*\)/g, "");
const typeOf = (c) => (c.type_line || "").toLowerCase();
const single = (w) => [w, w.replace(/ies$/, "y").replace(/ves$/, "f").replace(/s$/, "")];
const hasType = (c, t) => new RegExp("\\b" + t + "s?\\b").test(typeOf(c));
const nonland = cards.filter((c) => !hasType(c, "land"));
const cmd = textOf(commander);

// ---- what the commander uses ----
const KINDS = ["artifact", "enchantment", "aura", "equipment", "vehicle", "creature", "instant", "sorcery", "planeswalker"];
const wordsToTypes = (s) => s.split(/,|\band\b|\bor\b|\/|\s+/).map((w) => w.trim()).filter(Boolean)
  .map((w) => single(w).find((x) => TYPES.has(x) || KINDS.includes(x))).filter(Boolean);
const filter = new Set();
for (const m of cmd.matchAll(/(?:put all|reveal (?:an?|any number of)|you may cast|cast) ((?:[a-z]+(?:, | and | or | and\/or )?){1,4}) (?:cards?|spells?)\b[^.]*?(?:from among them|top of your library|into your hand)/g)) {
  for (const t of wordsToTypes(m[1])) if (t !== "creature") filter.add(t);
}
const anthem = new Set();
for (const m of cmd.matchAll(/(?:other|each) ([a-z]+) (?:creatures )?you control gets? \+/g)) for (const t of wordsToTypes(m[1])) anthem.add(t);
const vehicleEngine = /\bvehicle/.test(cmd);
const rewardsCreatures = filter.size > 0 || anthem.size > 0 || /creatures? you control|whenever (?:a|another) [a-z ]*creature/.test(cmd);
const allows = { alone: /\balone\b/.test(cmd), background: /choose a background/.test(cmd) };

// ---- deck counts ----
const typeCount = (t) => cards.filter((c) => hasType(c, t)).length;
const spells = cards.filter((c) => /instant|sorcery/.test(typeOf(c))).length;
const isWipe = (t) => /destroy all (?:[a-z ]*)?creatures|exile all (?:[a-z ]*)?creatures|deals? \d+ damage to each creature|all creatures get -/.test(t);
const wipes = nonland.filter((c) => isWipe(textOf(c)));
const isRemoval = (t) => /(?:destroy|exile) (?:up to one )?target|deals? (?:\d+|x) damage to (?:any|target)|counter target|return target [a-z ]*(?:creature|permanent|nonland)[a-z ]* to its owner's hand|can't attack or block/.test(t);
const isRamp = (t) => /\badd \{|add (?:one|two|three) mana|search your library for [^.]*\bland/.test(t);

// ---- read each card ----
const rows = [];
for (const c of nonland) {
  const full = textOf(c), ty = typeOf(c);
  const t = full.replace(/"[^"]*"/g, ""); // a token's quoted abilities are the token's (Reckoner Bankbuster's Pilot)
  const uses = [];
  for (const f of filter) if (hasType(c, f)) uses.push("kept by " + f + " filter");
  for (const a of anthem) if (hasType(c, a)) uses.push(a + " anthem");
  if (vehicleEngine && hasType(c, "vehicle") && !filter.has("vehicle")) uses.push("vehicle");
  // a token of the filter or anthem type is used too (Dwarven Hammer's Dwarf, United Front's Allies)
  for (const m of full.matchAll(/create [^.]*?creature tokens?/g)) {
    const tt = m[0].split(/\s+/).flatMap(single).find((x) => filter.has(x) || anthem.has(x));
    if (tt) uses.push("makes " + tt + " tokens");
  }
  const flags = [];
  // a named creature type in a condition, not in a token it makes
  // Wide test 2026-12-10 (80 decks): skipped as not real needs: an optional upgrade (Dragon's Fire: "you may reveal a
  // Dragon"), a lord line (Fell Flagship: "Pirates you control get +1/+0" on a card with its own job), a type the card makes
  // itself (Quina's Frogs, Gift of Compleation's incubated Phyrexian, Thrumming Hivepool's Slivers). A list ("an artifact or
  // Artificer", "Frog, Rabbit, Raccoon, or Squirrel") is met by any of its types together.
  const makes = (tt) => new RegExp("\\b" + tt + "s? (?:[a-z]+ )?(?:artifact )?creature tokens?").test(full) || (tt === "phyrexian" && /incubate/.test(full));
  const named = new Map();
  for (const sentence of t.split(/[.\n]/)) {
    if (/you may reveal|additional cost|if you revealed|you control get|you control have/.test(sentence)) continue;
    const s = sentence.replace(/create [^.]*?tokens?/g, "");
    for (const m of s.matchAll(/(?:\bby an?|\bcontrol an?|\banother|\bother|\bfor each|\bsacrifice an?|\bif you control an?|\bwhenever an?) (?:untapped )?((?:[a-z]+, )*[a-z]+(?:,? (?:or|and\/or|and) [a-z]+)?)(?=s? you control|s?\b)/g)) {
      const ts = [...new Set(m[1].split(/,\s*|\s+/).flatMap((w) => single(w).filter((x) => TYPES.has(x) || KINDS.includes(x)).slice(0, 1)))];
      const tt = ts.find((x) => TYPES.has(x));
      if (!tt || ts.some((x) => hasType(c, x) || makes(x))) continue;
      if (!/you control|by an?|control an?|sacrifice/.test(s)) continue;
      named.set(ts.join("/"), ts);
    }
  }
  for (const [, ts] of named) { const n = ts.reduce((a, x) => a + typeCount(x), 0); if (n < 3) flags.push(`NEED ${ts.join(" or ")} (deck has ${n})`); }
  const noncreature = nonland.filter((x) => !hasType(x, "creature")).length;
  if (/magecraft|whenever you cast (?:or copy )?an instant or sorcery/.test(t) && spells < 10) flags.push(`NEED instants/sorceries (deck has ${spells})`);
  else if (/whenever you cast a noncreature/.test(t) && noncreature < 15) flags.push(`NEED noncreature spells (deck has ${noncreature})`);
  if (/attacks alone|attack alone/.test(t) && !allows.alone) flags.push("NEED attacking alone (commander never does)");
  // Not flagged: a Background in the 99 still works ("Commander creatures you own have ..." from the battlefield); it does
  // not need to be chosen as a commander (rules check 2026-12-10; the first version flagged 12 of them wrongly).
  if (vehicleEngine && /crews? vehicles|vehicles you control have crew|saddles mounts and crews/.test(t)) flags.push("REPEAT crewing (the commander crews)");
  if (filter.size && /look at the top|reveal the top/.test(t)) {
    const dug = new Set(); for (const m of t.matchAll(/reveal (?:an?|up to [a-z]+) ((?:[a-z]+(?:, | and | or )?){1,3}) cards?/g)) for (const x of wordsToTypes(m[1])) dug.add(x);
    const same = [...dug].filter((x) => filter.has(x)); if (same.length) flags.push("REPEAT the commander's dig (" + same.join(", ") + ")");
  }
  if (rewardsCreatures && isWipe(t) && wipes.length >= 2) flags.push(`FIGHT creature wipe (${wipes.length} in a creature deck)`);
  const miss = filter.size && !uses.length && !flags.length && !isRemoval(t) && !isRamp(t);
  rows.push({ name: c.name, uses, flags, miss });
}

// ---- report ----
const hits = nonland.filter((c) => [...filter].some((f) => hasType(c, f))).length;
console.log(`${commander.name}: ${nonland.length} nonland cards`);
console.log(`  commander filter: ${[...filter].join(", ") || "-"} | anthem: ${[...anthem].join(", ") || "-"} | vehicle engine: ${vehicleEngine}`);
if (filter.size) console.log(`  filter hits ${hits} of ${nonland.length} nonland (${Math.round(100 * hits / nonland.length)}%)`);
const flagged = rows.filter((r) => r.flags.length), missed = rows.filter((r) => r.miss);
console.log(`\nflags (${flagged.length}):`); for (const r of flagged) console.log("  " + r.name.padEnd(34) + r.flags.join("; "));
if (filter.size) { console.log(`\nmisses (${missed.length}): the filter misses it, no other use, not removal or ramp`); console.log("  " + missed.map((r) => r.name).join("; ")); }
// A commander that discovers N (or cascades) skips every nonland above its cap: a budget, not a wall (Seth 2026-12-10,
// U.S.S. Discovery: 3-5 cards over 5 are "worth the gamble"). A Room's mana value in the library is both halves (Moldering Gym // Weight Room: 9).
const cap = (cmd.match(/\bdiscover (\d+)/) || [])[1];
if (cap) {
  const over = nonland.filter((c) => c.cmc > +cap), at = nonland.filter((c) => c.cmc === +cap).length;
  console.log(`\ndiscover ${cap}: ${over.length} nonland over the cap (a trigger skips one ~${Math.round(100 * over.length / nonland.length)}% of the time), ${at} at exactly ${cap}`);
  if (over.length) console.log("  over: " + over.map((c) => `${c.name} (${c.cmc})`).join("; "));
}
const multi = rows.filter((r) => r.uses.length >= 2);
if (multi.length) console.log(`\nused 2+ ways (${multi.length}): ` + multi.map((r) => r.name).join("; "));
