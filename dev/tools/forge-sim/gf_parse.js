// Read Forge goldfish logs (a deck vs work/decks/Goldfish.dck: Emrakul + 99 Wastes, which only plays lands) and report how
// the deck's own game goes under Forge's rules and AI, turn by turn of its own.
// Usage: node dev/tools/forge-sim/gf_parse.js <log> [<log> ...]
//   kill    median own turn the goldfish (40 life) dies (99 = alive when the game stopped)
//   cmd     median own turn the commander is first cast (99 = never)
//   dmg5/7  life the goldfish has lost by the end of own turns 5 and 7
//   cast5/8 spells cast by own turns 5 and 8 (own casts, any turn)
//   trig8   triggered abilities of the deck put on the stack by own turn 8 (its engines running)
//   idle    own turns 3-8 with no spell cast (the deck had nothing to do)
//   land6   land drops in own turns 1-6
const fs = require("fs");
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : "-"; };
const avg = (a) => (a.length ? (a.reduce((s, v) => s + v, 0) / a.length).toFixed(1) : "-");

const byDeck = {};
for (const file of process.argv.slice(2)) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  let g = null;
  const finish = () => {
    if (!g || !g.me) return;
    const d = (byDeck[g.me] = byDeck[g.me] || []);
    d.push(g);
  };
  for (const l of lines) {
    let m;
    if (/^Turn: Turn 1 \(/.test(l)) { finish(); g = { me: null, own: 0, life: 40, kill: 99, cmd: 99, dmgAt: {}, castAt: {}, trigAt: {}, idle: 0, land6: 0, castThisTurn: 0, casts: 0, trigs: 0, cmdName: null }; }
    if (!g) continue;
    if ((m = l.match(/^Turn: Turn \d+ \(Ai\(\d\)-(.+)\)$/))) {
      const who = m[1];
      if (who === "Goldfish") continue;
      if (!g.me) g.me = who;
      if (g.own >= 3 && g.own <= 8 && !g.castThisTurn) g.idle++;
      g.own++; g.castThisTurn = 0;
      continue;
    }
    if (!g.me) {
      // the goldfish may go first; the deck's name shows up on its first line
      if ((m = l.match(/^(?:Mulligan|Add To Stack|Land): Ai\(\d\)-(.+?) (?:has|cast|played|triggered)/)) && m[1] !== "Goldfish") g.me = m[1];
    }
    if (g.me && l.startsWith("Add To Stack: ") && l.includes(g.me + " cast ")) {
      g.casts++; g.castThisTurn++;
      const name = l.split(" cast ")[1];
      if (g.cmd === 99 && g.me.startsWith(name.split(" targeting")[0].split(" (")[0].trim().split(",")[0])) g.cmd = Math.max(1, g.own);
    }
    if (g.me && l.startsWith("Add To Stack: ") && l.includes(g.me + " triggered ")) g.trigs++;
    if (g.me && l.startsWith("Land: ") && l.includes(g.me + " played ") && g.own <= 6) g.land6++;
    if ((m = l.match(/^Life: Life: Ai\(\d\)-Goldfish (-?\d+) > (-?\d+)/))) { g.life = Number(m[2]); if (g.life <= 0 && g.kill === 99) g.kill = Math.max(1, g.own); }
    for (const T of [5, 7, 8]) if (g.own === T) { g.dmgAt[T] = 40 - g.life; g.castAt[T] = g.casts; g.trigAt[T] = g.trigs; }
    if (/^Game Result/.test(l)) { finish(); g = null; }
  }
}

const cols = ["games", "kill", "cmd", "dmg5", "dmg7", "cast5", "cast8", "trig8", "idle", "land6"];
console.log("deck".padEnd(34) + cols.map((c) => c.padStart(7)).join(""));
for (const [deck, games] of Object.entries(byDeck)) {
  // a game that ended early carries its last value forward
  const at = (g, key, T) => { for (let t = T; t >= 1; t--) if (g[key][t] !== undefined) return g[key][t]; return key === "dmgAt" ? 40 - g.life : 0; };
  const row = {
    games: games.length, kill: med(games.map((g) => g.kill)), cmd: med(games.map((g) => g.cmd)),
    dmg5: avg(games.map((g) => (g.own >= 5 ? at(g, "dmgAt", 5) : 40 - Math.max(0, g.life)))),
    dmg7: avg(games.map((g) => (g.own >= 7 ? at(g, "dmgAt", 7) : 40 - Math.max(0, g.life)))),
    cast5: avg(games.map((g) => (g.own >= 5 ? at(g, "castAt", 5) : g.casts))),
    cast8: avg(games.map((g) => (g.own >= 8 ? at(g, "castAt", 8) : g.casts))),
    trig8: avg(games.map((g) => (g.own >= 8 ? at(g, "trigAt", 8) : g.trigs))),
    idle: avg(games.map((g) => g.idle)), land6: avg(games.map((g) => g.land6)),
  };
  console.log(deck.slice(0, 33).padEnd(34) + cols.map((c) => String(row[c]).padStart(7)).join(""));
}
