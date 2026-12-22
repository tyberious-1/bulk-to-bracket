// events.js: turn the duel log lines on stdin ("  [type] message") into a short plain-words recap.
// Used by play.sh so a player sees what the opponents did, without reading raw log lines.
// Groups: a run of death lines becomes one "DIED" line; damage from one spell becomes one line; combat damage is summed per target.
const lines = require("fs").readFileSync(0, "utf8").split("\n");
const clean = (s) => s.replace(/\s*\(\d{1,4}\)/g, "").replace(/ {2,}/g, " ").trim();
const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const out = [];
let died = [], dmg = {}, combat = {}, flush = () => {};
function countNames(arr) { const m = new Map(); for (const n of arr) m.set(n, (m.get(n) || 0) + 1); return [...m].map(([n, c]) => (c > 1 ? c + "x " : "") + n).join(", "); }
function flushAll() {
  if (died.length) { out.push(`  DIED (${died.length}): ${short(countNames(died), 400)}`); died = []; }
  for (const [src, v] of Object.entries(dmg)) out.push(v.targets > 1 && v.each ? `  ${src}: ${v.each} damage to each of ${v.targets} creatures/players` : `  ${src}: ${v.n} damage dealt`);
  dmg = {};
  for (const [tgt, v] of Object.entries(combat)) out.push(`  combat damage to ${tgt}: ${v.total} (from ${countNames(v.src)})`);
  combat = {};
}
let last = ""; const seenNoBlock = new Set();
for (const raw of lines) {
  const m = raw.match(/^  \[([a-z_]+)\] (.*)$/);
  if (!m) continue;
  const [, type, msgRaw] = m;
  const msg = clean(msgRaw);
  let x;
  if (type === "effect_replaced" || type === "mana") continue;
  if (type === "zone_change") {
    if ((x = msg.match(/^(.*) was put into Graveyard from Battlefield\./))) { died.push(x[1]); continue; }
    if (/countered spell/.test(msg)) { flushAll(); out.push("      -> the spell was COUNTERED"); continue; }
    continue;
  }
  if (type === "damage") {
    if ((x = msg.match(/^(.*) deals (\d+) combat damage to (.*)\.$/))) { const t = (combat[x[3]] ||= { total: 0, src: [] }); t.total += +x[2]; t.src.push(x[1]); continue; }
    if ((x = msg.match(/^(.*) deals (\d+) damage to (.*)\.$/))) { const d = (dmg[x[1]] ||= { n: 0, targets: 0, each: x[2] }); d.n += +x[2]; d.targets++; continue; }
    continue;
  }
  flushAll();
  if (type === "turn" && (x = msg.match(/^Turn (\d+) \((.*)\)/))) { out.push("", `== Turn ${x[1]}: ${x[2]} ==`); continue; }
  if (type === "land") { out.push("  " + msg.replace(/ played /, " played the land ")); continue; }
  if (type === "stack_add") {
    if ((x = msg.match(/^(.*?) cast (.*?)(?: targeting \[(.*)\])?$/))) { out.push(`  ${x[1]} CAST ${x[2]}${x[3] ? ", aimed at " + x[3] : ""}`); continue; }
    if ((x = msg.match(/^(.*?) activated (.*?)(?: targeting \[(.*)\])?$/))) { out.push(`  ${x[1]} used ${x[2]}${x[3] ? " on " + x[3] : ""}`); continue; }
    if ((x = msg.match(/^(.*?) triggered (.*)$/))) { const l = `  (trigger) ${x[1]}'s ${x[2]}`; if (l !== last) out.push(l); last = l; continue; }
    continue;
  }
  if (type === "stack_resolve") {
    // keep the effect text of spells and abilities, short; skip bare creature resolutions ("Name - Creature 2 / 2")
    if (/ - Creature \d+ \/ \d+$/.test(msg) || /^[^-]*$/.test(msg) && msg.length < 40) continue;
    out.push("      result: " + short(msg.replace(/^.*? - /, ""), 170)); continue;
  }
  if (type === "combat") {
    for (const part of msg.split(" / ")) {
      if ((x = part.match(/^(.*?) assigned (.*?) to block (.*?)\.?$/))) out.push(`  ${x[1]} BLOCKS ${x[3]} with ${x[2]}`);
      else if ((x = part.match(/^(.*?) assigned (.*?) to attack (.*?)\.?$/))) out.push(`  ${x[1]} ATTACKS ${x[3]} with ${short(countNames(x[2].split(/, | and /)), 160)}`);
      else if (/didn.t block/.test(part)) { const p = part.match(/^(.*?) didn.t block/)[1]; if (!seenNoBlock.has(p)) { seenNoBlock.add(p); out.push(`  ${p} did not block`); } }
      else out.push("  " + short(part, 200));
    }
    continue; }
  if (type === "life") { out.push("  " + msg); continue; }
  if (type === "discard") { out.push("  " + msg); continue; }
  if (type === "mulligan") { out.push("  " + msg); continue; }
}
flushAll();
console.log(out.slice(-70).join("\n"));
