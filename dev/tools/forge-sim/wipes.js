// wipes.js <log> [<log> ...]: what happens in Forge pod games when a board wipe resolves (Seth 2026-12-10: "I don't like
// wipes but other people do; test what happens when a wipe is played"). A wipe = a resolving spell or ability whose text
// says "each creature" / "all creatures" (destroy, exile, damage, -N/-N). Per wipe: who cast it, the turn, how many cards
// each player lost from the battlefield right after it, and who won the game.
// Owners are known only for cards that player cast, played or triggered earlier in the game (tokens and never-cast cards
// count as "unknown"). Prints: wipes per deck, the caster's win rate in games it wiped vs its games overall, and whether
// the player who lost the most went on to win.
const fs = require("fs");
const logs = process.argv.slice(2);
if (!logs.length) { console.error("usage: node wipes.js <log>..."); process.exit(1); }
const WIPE = /each creature|all creatures|exile all (?:nonland )?(?:artifacts and )?creatures|destroy all (?:other )?(?:nonland )?(?:[a-z]+ )?creatures|all other creatures/i;
const short = (s) => s.replace(/ H$/, "").split(",")[0];
const deck = {}; // deck -> {games, wins, wipeGames, wipeWins, wipes}
const mostHurt = { wins: 0, n: 0 }, byTurn = {};
const wipesSeen = [];
let gamesTotal = 0;
for (const f of logs) {
  const text = fs.readFileSync(f, "utf8");
  for (const g of text.split(/^Game Result: .*$/m)) {
    if (!/Game Outcome: /.test(g)) continue;
    const winM = g.match(/Ai\(\d\)-(.+?) has won/);
    if (!winM) continue;
    gamesTotal++;
    const winner = short(winM[1]);
    const lines = g.split("\n");
    const owner = new Map(); const players = new Set(); let turn = 0; const turnOf = {};
    const gameWipes = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      let m;
      if ((m = l.match(/^Turn: Turn (\d+) \(Ai\(\d\)-(.+)\)$/))) { turn = +m[1]; players.add(short(m[2])); continue; }
      if ((m = l.match(/^Add To Stack: Ai\(\d\)-(.+?) (?:cast|triggered|activated) (.+?)(?: targeting.*)?$/))) { owner.set(m[2].trim(), short(m[1])); continue; }
      if ((m = l.match(/^Land: Ai\(\d\)-(.+?) played (.+?)(?: \(\d+\))?$/))) { owner.set(m[2].trim(), short(m[1])); continue; }
      if ((m = l.match(/^Resolve Stack: (.+?) \(\d+\) - (.*)$/)) && WIPE.test(m[2]) && /destroy|exile|damage|gets? -\d|sacrifice/i.test(m[2]) && !/you control|tap all|\+1\/\+1 counter on each|Whenever a player casts/i.test(m[2])) {
        const card = m[1];
        const caster = owner.get(card) || "?";
        const lost = {};
        for (let j = i + 1; j < lines.length && /^(Zone Change|Damage|Replacement Effect):/.test(lines[j]); j++) {
          const z = lines[j].match(/^Zone Change: (.+?) \(\d+\) was put into (?:Graveyard|Exile) from Battlefield/);
          if (z) { const o = owner.get(z[1]) || "unknown"; lost[o] = (lost[o] || 0) + 1; }
        }
        gameWipes.push({ card, caster, turn: Math.ceil(turn / Math.max(players.size, 1)), lost }); // turn = round (Forge counts every player's turn)
      }
    }
    for (const p of players) { deck[p] = deck[p] || { games: 0, wins: 0, wipeGames: 0, wipeWins: 0, wipes: 0 }; deck[p].games++; if (p === winner) deck[p].wins++; }
    const casters = new Set(gameWipes.map((w) => w.caster));
    for (const c of casters) if (deck[c]) { deck[c].wipeGames++; if (c === winner) deck[c].wipeWins++; }
    for (const w of gameWipes) {
      if (deck[w.caster]) deck[w.caster].wipes++;
      const known = Object.entries(w.lost).filter(([o]) => o !== "unknown");
      const total = Object.values(w.lost).reduce((a, b) => a + b, 0);
      wipesSeen.push({ ...w, winner, total });
      const band = w.turn <= 5 ? "round <=5" : w.turn <= 8 ? "round 6-8" : "round 9+";
      byTurn[band] = byTurn[band] || { n: 0, casterWon: 0 }; byTurn[band].n++; if (w.caster === winner) byTurn[band].casterWon++;
      if (known.length >= 2) {
        known.sort((a, b) => b[1] - a[1]);
        if (known[0][1] > known[1][1]) { mostHurt.n++; if (known[0][0] === winner) mostHurt.wins++; }
      }
    }
  }
}
console.log(`${gamesTotal} games, ${wipesSeen.length} wipes resolved`);
console.log("\ndeck                 games  win%  | games it wiped  win% in those | wipes");
for (const [d, s] of Object.entries(deck).sort((a, b) => b[1].wipes - a[1].wipes)) {
  if (!s.wipes && s.games < 20) continue;
  const pct = (a, b) => (b ? Math.round(100 * a / b) + "%" : "-").padStart(5);
  console.log(`${d.slice(0, 20).padEnd(20)} ${String(s.games).padStart(5)} ${pct(s.wins, s.games)}  | ${String(s.wipeGames).padStart(14)} ${pct(s.wipeWins, s.wipeGames)}         | ${s.wipes}`);
}
console.log("\ncaster won the game, by when the wipe resolved:");
for (const [b, s] of Object.entries(byTurn)) console.log(`  ${b.padEnd(10)} ${s.casterWon}/${s.n} (${Math.round(100 * s.casterWon / s.n)}%)`);
console.log(`\nthe player who lost the most cards to a wipe still won: ${mostHurt.wins}/${mostHurt.n} (${mostHurt.n ? Math.round(100 * mostHurt.wins / mostHurt.n) : 0}%; a fair share of 4 players is 25%)`);
const avg = wipesSeen.length ? (wipesSeen.reduce((a, w) => a + w.total, 0) / wipesSeen.length).toFixed(1) : 0;
console.log(`cards off the battlefield per wipe: ${avg} on average`);
const cards = {}; for (const w of wipesSeen) cards[w.card] = (cards[w.card] || 0) + 1;
console.log("wipe cards seen: " + Object.entries(cards).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(", "));
