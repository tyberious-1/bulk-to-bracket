// landsread.js <log> [<log> ...]: read Forge games of one test deck (seat 1) against 3 land-only decks (LANDS_*.dck: an
// uncastable commander and 99 Wastes). Seth's baseline (2026-12-09): nobody interacts, so the games show how fast Forge
// itself pilots the deck to a kill (the real rules engine, not goldfish.js's model).
// Per game: the test deck's own turn when each opponent died (an opponent's death = the test deck's turn count at that
// opponent's last turn, +1, since Forge logs losses only at the end) and the turn the last one died.
// Prints kill-1st / kill-all median and spread, games with no full kill (clock ran out), how each loss happened.
const fs = require("fs");
const logs = process.argv.slice(2);
if (!logs.length) { console.error("usage: node landsread.js <log>..."); process.exit(1); }
const firsts = [], alls = [], how = {}; let games = 0, noKill = 0, deckName = "";
for (const f of logs) {
  const text = fs.readFileSync(f, "utf8");
  for (const g of text.split(/^Game Result: .*$/m)) {
    if (!/Game Outcome: /.test(g)) continue;
    games++;
    let own = 0; const lastOwnAt = {};
    for (const m of g.matchAll(/^Turn: Turn \d+ \(Ai\((\d)\)-(.*)\)$/gm)) {
      if (m[1] === "1") { own++; deckName = m[2]; } else lastOwnAt[m[1]] = own;
    }
    const won = /Ai\(1\)-.* has won/.test(g) && (g.match(/has won/g) || []).length === 1;
    for (const m of g.matchAll(/Ai\((\d)\)-.* has lost (?:because |due to )?(.*)$/gm)) {
      const k = m[2].replace(/\d+/g, "N"); how[k] = (how[k] || 0) + 1;
    }
    if (!won) { noKill++; continue; }
    const deaths = Object.values(lastOwnAt).map((t) => t + 1).sort((a, b) => a - b);
    firsts.push(deaths[0]); alls.push(own);
  }
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : "-"; };
console.log(`${deckName}: ${games} games, full kill in ${games - noKill}${noKill ? ` (${noKill} no kill, clock ran out)` : ""}`);
console.log(`  turn of 1st kill  median ${q(firsts, 0.5)}  (fast 25% ${q(firsts, 0.25)}, slow 25% ${q(firsts, 0.75)})`);
console.log(`  turn of last kill median ${q(alls, 0.5)}  (fast 25% ${q(alls, 0.25)}, slow 25% ${q(alls, 0.75)})`);
console.log(`  losses by: ${Object.entries(how).map(([k, v]) => `${k} ${v}`).join(", ")}`);
