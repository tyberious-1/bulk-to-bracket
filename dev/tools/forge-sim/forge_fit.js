// Can Forge judge this deck? Flags what Forge's AI plays badly, read from the card scripts, before a pod is spent on it.
// Usage (repo root): FORGE_CARDS=<unzipped cardsfolder> node dev/tools/forge-sim/forge_fit.js <deck.dck> [...]
// Limits measured 2026-12-01 on 313 Hardest-AI pod games (memory: forge-limits-2026-12-01):
//   aiAll / aiRand  cards Forge's own scripts mark AI:RemoveDeck:All (the AI cannot play it) / :Random (plays it poorly)
//   mayCopy         "you may copy" effects: the AI copies only its own spells and never checks harm (Ivy: 0 of 55)
//   counters        counterspells: the AI spends them on the first legal target (3 of ~680 wipes countered)
//   oppChoice       cards whose value rests on an opponent's choice or cast (Nyota Uhura, Peace in Our Time, voting)
//   missing         cards with no Forge script (Forge cannot load the deck)
//   aiIdle          (2026-12-20, 92 pod games) non-mana abilities whose cost sacrifices another creature or adds a counter to
//                   the card itself: the AI left them unused (Pyre of Heroes idle in 4 of 4 games, Skyclave Shadowcat, Dai Li
//                   Censor; Yisan's search never activated in 4 games). Not in Forge's own AI flags. A deck or commander built
//                   on them cannot be judged in Forge. Commander aiIdle makes the verdict RED.
// Verdict: RED if the commander is AI-unplayable or a may-copy engine, or a card is missing; AMBER if the commander
// rests on opponents (its trigger still fires, but the value is out of the deck's hands), 5+ flagged cards or 8+
// counterspells; else GREEN.
const fs = require("fs");
const path = require("path");
const CARD_DIR = process.env.FORGE_CARDS || path.join(__dirname, "work", "cardsfolder");

const index = new Map();
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".txt")) { const t = fs.readFileSync(p, "utf8"); const m = t.match(/^Name:(.*)$/m); if (m) index.set(m[1].trim().toLowerCase(), t); }
  }
})(CARD_DIR);

function flags(script) {
  const front = script.split(/^ALTERNATE$/m)[0];
  const f = [];
  if (/^AI:RemoveDeck:All/m.test(front)) f.push("aiAll");
  else if (/^AI:RemoveDeck:Random/m.test(front)) f.push("aiRand");
  if (/CopySpellAbility/.test(front) && /OptionalDecider|you may copy/i.test(front)) f.push("mayCopy");
  if (/\$ Counter\b/.test(front) && /TargetType\$ Spell|ValidTgts\$ Card|counter target/i.test(front)) f.push("counters");
  // a sacrifice outlet that also costs mana ("Cost$ 1 B Sac<1/Creature...>"), or a cost that puts a counter on the card itself
  // (Yisan's verse counter); free outlets were used (Umbral Collar Zealot: 7 activations), loyalty costs are planeswalkers
  if (/^A:AB\$ (?!Mana\b)[^|]*\| Cost\$ (?:[^|]*\b(?:\d+|[WUBRGCX])\b[^|]*Sac<\d+\/Creature|[^|]*AddCounter<\d+\/(?!P1P1|LOYALTY))/m.test(front) && !f.includes("aiAll")) f.push("aiIdle");
  if (/ValidActivatingPlayer\$ Opponent|Activator\$ Opponent|an opponent casts|each opponent may|Vote|UnlessPayer\$ Opponent|that player may draw/i.test(front)) f.push("oppChoice");
  return f;
}

for (const file of process.argv.slice(2)) {
  let section = "", name = path.basename(file, ".dck");
  const out = { aiAll: [], aiRand: [], aiIdle: [], mayCopy: [], counters: [], oppChoice: [], missing: [] };
  let cmdFlags = [];
  for (const raw of fs.readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    const s = line.match(/^\[(.*)\]$/); if (s) { section = s[1].toLowerCase(); continue; }
    if (/^Name=/.test(line)) { name = line.slice(5); continue; }
    const m = line.match(/^(\d+)\s+(.+)$/); if (!m) continue;
    const card = m[2].split("|")[0].trim();
    const script = index.get(card.toLowerCase()) || index.get(card.split(" // ")[0].toLowerCase());
    if (!script) { out.missing.push(card); continue; }
    const f = flags(script);
    for (const k of f) out[k].push(card);
    if (section === "commander") cmdFlags = cmdFlags.concat(f.filter((k) => k !== "counters"));
  }
  const flagged = out.aiAll.length + out.aiRand.length + out.aiIdle.length + out.mayCopy.length + out.oppChoice.length;
  const cmdRed = cmdFlags.some((k) => k !== "oppChoice");
  const verdict = cmdRed || out.missing.length ? "RED" : flagged >= 5 || cmdFlags.length || out.counters.length >= 8 ? "AMBER" : "GREEN";
  console.log(`${verdict.padEnd(6)} ${name}` + (cmdFlags.length ? `  (commander: ${cmdFlags.join(", ")})` : ""));
  for (const [k, v] of Object.entries(out)) if (v.length) console.log(`   ${k.padEnd(9)} ${v.length}: ${v.slice(0, 8).join(", ")}${v.length > 8 ? ", ..." : ""}`);
}
